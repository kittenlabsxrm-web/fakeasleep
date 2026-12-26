import type {
  GameSnapshot,
  GiftTier,
  RawNormalizedPayload,
  SantaState,
  ScoreBreakdown,
  ScorePopup,
  SignalSample,
  SignalSourceMode,
} from './types.ts';

export interface Point2D {
  x: number;
  y: number;
}

// MediaPipe 478-point eye landmark indices
export const LEFT_EYE_IDX = [33, 160, 158, 133, 153, 144] as const;
export const RIGHT_EYE_IDX = [362, 385, 387, 263, 373, 380] as const;

export function dist2D(a: Point2D, b: Point2D): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/**
 * Computes Eye Aspect Ratio (EAR) for a 6-point eye contour.
 * Works identically for normalized (0..1) or pixel coordinates.
 */
export function computeEyeAspectRatio(pts: readonly Point2D[]): number | null {
  if (pts.length < 6) return null;
  const horiz = dist2D(pts[0], pts[3]);
  if (horiz <= 1e-6) return null;
  const v1 = dist2D(pts[1], pts[5]);
  const v2 = dist2D(pts[2], pts[4]);
  return (v1 + v2) / (2 * horiz);
}

/**
 * Computes mean EAR from a 478-point facial landmark list.
 */
export function computeMeanEARFromLandmarks(landmarks: readonly Point2D[]): number | null {
  if (landmarks.length < 388) return null;
  const left = LEFT_EYE_IDX.map((i) => landmarks[i]);
  const right = RIGHT_EYE_IDX.map((i) => landmarks[i]);
  const earL = computeEyeAspectRatio(left);
  const earR = computeEyeAspectRatio(right);
  if (earL === null && earR === null) return null;
  if (earL === null) return earR;
  if (earR === null) return earL;
  return (earL + earR) / 2;
}

interface TracePoint {
  t: number;
  v: number;
}

/**
 * Anti-flatline breathing calm detector.
 * Returns { score: 0..1, estimatedRateBpm, isFlatline, amplitude }.
 * A flatline or missing signal NEVER counts as calm fake sleep.
 */
export class BreathingCalmTracker {
  private buffer: TracePoint[] = [];
  private readonly windowMs = 10000;
  private readonly minAmplitudeFloor: number;

  constructor(minAmplitudeFloor = 0.08) {
    this.minAmplitudeFloor = minAmplitudeFloor;
  }

  public reset(): void {
    this.buffer = [];
  }

  public push(timestampMs: number, value: number): void {
    if (!Number.isFinite(value)) return;
    this.buffer.push({ t: timestampMs, v: value });
    const cutoff = timestampMs - this.windowMs;
    while (this.buffer.length > 0 && this.buffer[0].t < cutoff) {
      this.buffer.shift();
    }
  }

  public getHistory(maxPoints = 96): number[] {
    if (this.buffer.length <= maxPoints) {
      return this.buffer.map((p) => p.v);
    }
    const step = this.buffer.length / maxPoints;
    const out: number[] = [];
    for (let i = 0; i < maxPoints; i++) {
      out.push(this.buffer[Math.floor(i * step)].v);
    }
    return out;
  }

  public evaluate(nowMs: number): {
    score: number;
    estimatedRateBpm: number | null;
    isFlatline: boolean;
    amplitude: number;
    phase: 'inhale' | 'exhale' | 'neutral';
  } {
    const cutoff = nowMs - this.windowMs;
    while (this.buffer.length > 0 && this.buffer[0].t < cutoff) {
      this.buffer.shift();
    }

    if (this.buffer.length < 12) {
      return {
        score: 0,
        estimatedRateBpm: null,
        isFlatline: true,
        amplitude: 0,
        phase: 'neutral',
      };
    }

    const spanMs = this.buffer[this.buffer.length - 1].t - this.buffer[0].t;
    let min = Infinity;
    let max = -Infinity;
    let sum = 0;
    for (const p of this.buffer) {
      if (p.v < min) min = p.v;
      if (p.v > max) max = p.v;
      sum += p.v;
    }
    const mean = sum / this.buffer.length;
    const amplitude = max - min;

    // Anti-flatline guard: too little movement is either signal loss or breath-hold, not calm rhythmic breathing.
    if (amplitude < this.minAmplitudeFloor || spanMs < 2200) {
      return {
        score: 0,
        estimatedRateBpm: null,
        isFlatline: true,
        amplitude,
        phase: 'neutral',
      };
    }

    // Count smoothed upward zero-crossings around mean to estimate cadence
    const threshold = Math.max(this.minAmplitudeFloor * 0.35, amplitude * 0.16);
    let state = 0; // -1 below, 1 above
    const peakTimes: number[] = [];
    for (const p of this.buffer) {
      const d = p.v - mean;
      if (d > threshold && state <= 0) {
        if (peakTimes.length === 0 || p.t - peakTimes[peakTimes.length - 1] > 1400) {
          peakTimes.push(p.t);
        }
        state = 1;
      } else if (d < -threshold) {
        state = -1;
      }
    }

    let estimatedRateBpm: number | null = null;
    if (peakTimes.length >= 2) {
      const intervals: number[] = [];
      for (let i = 1; i < peakTimes.length; i++) {
        intervals.push(peakTimes[i] - peakTimes[i - 1]);
      }
      const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      if (avgInterval > 0) {
        estimatedRateBpm = 60000 / avgInterval;
      }
    }

    // Amplitude factor: deep slow fake-sleep breaths score higher
    const ampScore = Math.min(1, (amplitude - this.minAmplitudeFloor) / 0.55);

    // Cadence factor: ideal fake-sleep pace is 5 to 14 breaths/min
    let cadenceScore = 0.55;
    if (estimatedRateBpm !== null) {
      if (estimatedRateBpm >= 5 && estimatedRateBpm <= 14) {
        cadenceScore = 1.0;
      } else if (estimatedRateBpm < 5) {
        cadenceScore = Math.max(0.35, estimatedRateBpm / 5);
      } else {
        cadenceScore = Math.max(0.15, 1 - (estimatedRateBpm - 14) / 18);
      }
    }

    // Determine instantaneous exhale/inhale slope using last ~600ms
    const recent = this.buffer.slice(-Math.min(8, this.buffer.length));
    const slope = recent[recent.length - 1].v - recent[0].v;
    const phase = slope < -0.025 ? 'exhale' : slope > 0.025 ? 'inhale' : 'neutral';

    const rawScore = Math.max(0, Math.min(1, ampScore * 0.65 + cadenceScore * 0.35));
    return {
      score: rawScore,
      estimatedRateBpm,
      isFlatline: false,
      amplitude,
      phase,
    };
  }
}

/**
 * Normalizes live SmartSpectra payloads into debounced game signals.
 */
export class LiveSignalNormalizer {
  private readonly breathing = new BreathingCalmTracker(0.08);
  private eyeClosedSinceMs: number | null = null;
  private talkingSinceMs: number | null = null;
  private lastEyesClosed = false;
  private lastTalking = false;
  private pulseBaselineSamples: number[] = [];
  private pulseBaselineBpm: number | null = null;
  private smoothedPulseDelta = 0;

  public reset(): void {
    this.breathing.reset();
    this.eyeClosedSinceMs = null;
    this.talkingSinceMs = null;
    this.lastEyesClosed = false;
    this.lastTalking = false;
    this.pulseBaselineSamples = [];
    this.pulseBaselineBpm = null;
    this.smoothedPulseDelta = 0;
  }

  public getWaveformHistory(): number[] {
    return this.breathing.getHistory(96);
  }

  public ingest(payload: RawNormalizedPayload): SignalSample {
    const t = payload.timestampMs;

    // Eye closure debounce (>200ms continuous low EAR ignores quick natural blinks)
    const rawEyesClosed = payload.eyesClosed === true;
    if (rawEyesClosed) {
      if (this.eyeClosedSinceMs === null) this.eyeClosedSinceMs = t;
    } else {
      this.eyeClosedSinceMs = null;
    }
    const eyesClosed =
      rawEyesClosed && this.eyeClosedSinceMs !== null && t - this.eyeClosedSinceMs >= 200;
    this.lastEyesClosed = eyesClosed;

    // Talking debounce (>80ms sustained speech or giggle so it feels crisp and responsive)
    if (payload.talking) {
      if (this.talkingSinceMs === null) this.talkingSinceMs = t;
    } else {
      this.talkingSinceMs = null;
    }
    const talking =
      payload.talking && this.talkingSinceMs !== null && t - this.talkingSinceMs >= 80;
    this.lastTalking = talking;

    // Breathing waveform (support 1Hz batched upperTrace arrays from SmartSpectra SDK)
    if (Array.isArray(payload.breathingTraceBatch) && payload.breathingTraceBatch.length > 1) {
      const valid = payload.breathingTraceBatch.filter(
        (v): v is number => typeof v === 'number' && Number.isFinite(v)
      );
      if (valid.length > 1) {
        const span = Math.min(950, valid.length * 34);
        const startT = t - span;
        for (let i = 0; i < valid.length; i++) {
          const sampleT = startT + (span * i) / (valid.length - 1);
          this.breathing.push(sampleT, valid[i]);
        }
      } else if (valid.length === 1) {
        this.breathing.push(t, valid[0]);
      }
    } else if (payload.breathingTrace !== null && Number.isFinite(payload.breathingTrace)) {
      this.breathing.push(t, payload.breathingTrace);
    }
    const breathEval = this.breathing.evaluate(t);

    // Pulse ambience reference (first ~15 readings once valid)
    let pulseDelta = this.smoothedPulseDelta;
    if (payload.pulseBpm !== null && payload.pulseBpm >= 40 && payload.pulseBpm <= 165) {
      if (this.pulseBaselineBpm === null) {
        this.pulseBaselineSamples.push(payload.pulseBpm);
        if (this.pulseBaselineSamples.length >= 10) {
          const sum = this.pulseBaselineSamples.reduce((a, b) => a + b, 0);
          this.pulseBaselineBpm = sum / this.pulseBaselineSamples.length;
        }
      } else {
        const rawDelta = payload.pulseBpm - this.pulseBaselineBpm;
        this.smoothedPulseDelta = this.smoothedPulseDelta * 0.85 + rawDelta * 0.15;
        pulseDelta = this.smoothedPulseDelta;
      }
    }

    let qualityOk = payload.qualityOk;
    let qualityHint = payload.qualityHint || (qualityOk ? 'Ready' : 'Adjust face & lighting');

    // Never reward a flatline/missing breathing trace silently
    const breathingCalmScore = qualityOk && !breathEval.isFlatline ? breathEval.score : 0;
    if (!qualityOk) {
      qualityHint = payload.qualityHint || 'Signal paused: adjust face and lighting';
    } else if (breathEval.isFlatline && payload.breathingTrace !== null) {
      qualityHint = 'Deepen your breath slightly so Santa buys it';
    }

    return {
      timestampMs: t,
      qualityOk,
      qualityHint,
      eyesClosed: this.lastEyesClosed,
      eyeOpenness: payload.eyeOpenness ?? (this.lastEyesClosed ? 0.08 : 0.88),
      blinking: payload.blinking,
      talking: this.lastTalking,
      breathingTrace: payload.breathingTrace,
      breathingRateBpm: payload.breathingRateBpm ?? breathEval.estimatedRateBpm,
      breathingCalmScore,
      pulseBpm: payload.pulseBpm,
      pulseBaselineBpm: this.pulseBaselineBpm,
      pulseDelta,
    };
  }
}

/**
 * Deterministic numeric sample replay generator for testing the live HUD feel
 * on the public web preview without requiring a camera or API key.
 */
export function createSampleReplaySample(elapsedMs: number): SignalSample {
  const sec = elapsedMs / 1000;
  // Cycle: 0-4s peek, 4-14s fake deep sleep, 14-18s peek, 18-29s deep sleep, 29-31s brief giggle
  const cycle = sec % 32;
  const eyesClosed = (cycle >= 4 && cycle < 14) || (cycle >= 18 && cycle < 29);
  const talking = cycle >= 29.2 && cycle < 30.1;
  const breathFreqHz = eyesClosed ? 0.14 : 0.28; // ~8.4 BPM deep sleep vs ~16.8 BPM peeking
  const amp = eyesClosed ? 0.72 : 0.25;
  const trace = Math.sin(sec * Math.PI * 2 * breathFreqHz) * amp + Math.sin(sec * 1.1) * 0.04;
  const pulseBpm = Math.round(72 + (eyesClosed ? -3 : 4) + Math.sin(sec * 0.7) * 2);

  return {
    timestampMs: elapsedMs,
    qualityOk: true,
    qualityHint: 'Sample Replay (not a live camera)',
    eyesClosed,
    eyeOpenness: eyesClosed ? 0.05 : 0.9,
    blinking: Math.abs((sec % 4.3) - 2.1) < 0.09,
    talking,
    breathingTrace: trace,
    breathingRateBpm: Math.round(breathFreqHz * 60),
    breathingCalmScore: eyesClosed ? 0.82 : 0.18,
    pulseBpm,
    pulseBaselineBpm: 72,
    pulseDelta: pulseBpm - 72,
  };
}

export interface EngineCallbacks {
  onSantaStateChange?: (next: SantaState, prev: SantaState) => void;
  onGiftTierChange?: (tier: GiftTier) => void;
  onExhaleReward?: () => void;
  onHeartbeat?: () => void;
}

/**
 * Core 65-second Christmas Eve stealth game state machine.
 */
export class FakeAsleepEngine {
  public readonly roundDurationMs = 65000;
  public readonly calibrationTargetMs = 2000;

  private mode: SignalSourceMode = 'web-manual';
  private santaState: SantaState = 'IDLE';
  private santaStateElapsedMs = 0;
  private roundElapsedMs = 0;
  private deliveryProgress = 0;
  private sleepTrust = 0;
  private peekScore = 0;
  private peekCount = 0;
  private wasPeeking = false;
  private suspicion = 0;
  private maxSuspicion = 0;
  private peekPts = 0;
  private sleepPts = 0;
  private clutchPts = 0;
  private giftBonus = 0;
  private quietBonus = 0;
  private clutchAwardedThisTurn = false;
  private lastPeekPopupMs = -10000;
  private popupSeq = 0;
  private latestPopup: ScorePopup | null = null;
  private giftTier: GiftTier = 1;
  private pausedByQuality = false;
  private statusMessage = 'Christmas Eve';
  private subMessage = 'Pretend to sleep until Santa drops the big gift.';
  private caughtReason: string | null = null;
  private calibratedMs = 0;
  private zzzEvents = 0;
  private lastZzzEmitMs = -10000;
  private nextPhaseDurationMs = 6000;
  private inspectionCount = 0;
  private bestGiftTier: GiftTier = 0;
  private roundsWon = 0;

  private readonly manualBreathing = new BreathingCalmTracker(0.08);
  private manualBreathValue = 0;
  private lastReplayTime = 0;
  private lastSignal: SignalSample = {
    timestampMs: 0,
    qualityOk: true,
    qualityHint: 'Controls Ready',
    eyesClosed: false,
    eyeOpenness: 0.9,
    blinking: false,
    talking: false,
    breathingTrace: 0,
    breathingRateBpm: null,
    breathingCalmScore: 0,
    pulseBpm: 72,
    pulseBaselineBpm: 72,
    pulseDelta: 0,
  };
  private callbacks: EngineCallbacks;
  private lastHeartbeatMs = 0;

  constructor(callbacks: EngineCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public setMode(mode: SignalSourceMode): void {
    this.mode = mode;
    if (mode === 'web-manual' || mode === 'web-replay') {
      this.manualBreathing.reset();
    }
  }

  public getMode(): SignalSourceMode {
    return this.mode;
  }

  public startRound(options?: { skipCalibration?: boolean }): void {
    this.roundElapsedMs = 0;
    this.santaStateElapsedMs = 0;
    this.deliveryProgress = 0;
    this.sleepTrust = 0;
    this.peekScore = 0;
    this.peekCount = 0;
    this.wasPeeking = false;
    this.suspicion = 0;
    this.maxSuspicion = 0;
    this.peekPts = 0;
    this.sleepPts = 0;
    this.clutchPts = 0;
    this.giftBonus = 0;
    this.quietBonus = 0;
    this.clutchAwardedThisTurn = false;
    this.lastPeekPopupMs = -10000;
    this.latestPopup = null;
    this.giftTier = 1;
    this.pausedByQuality = false;
    this.caughtReason = null;
    this.calibratedMs = 0;
    this.zzzEvents = 0;
    this.lastZzzEmitMs = -10000;
    this.inspectionCount = 0;
    this.manualBreathing.reset();

    const needsCalibration =
      !options?.skipCalibration &&
      (this.mode === 'smartspectra-local' || this.mode === 'smartspectra-lan');

    if (needsCalibration) {
      this.transitionTo('CALIBRATING');
      this.statusMessage = 'Quick Signal Check';
      this.subMessage = 'Sit in soft light with face and shoulders visible.';
    } else {
      this.transitionTo('ENTERING');
      this.nextPhaseDurationMs = 5500;
      this.statusMessage = 'Santa is coming down the chimney...';
      this.subMessage = 'Peek while his back is turned. Shut your eyes when bells ring!';
    }
  }

  public returnToIdle(): void {
    this.transitionTo('IDLE');
    this.statusMessage = 'Christmas Eve';
    this.subMessage = 'Pretend to sleep until Santa drops the big gift.';
    this.pausedByQuality = false;
    this.caughtReason = null;
  }

  public step(
    dtMs: number,
    nowMs: number,
    input: {
      manualEyesClosed?: boolean;
      manualInhaling?: boolean;
      manualTalking?: boolean;
      micTalking?: boolean;
      liveSignal?: SignalSample | null;
    }
  ): GameSnapshot {
    const dt = Math.max(0, Math.min(100, dtMs));

    // Build current normalized signal depending on active mode
    let signal: SignalSample;
    const isCameraMode =
      this.mode === 'smartspectra-local' ||
      this.mode === 'smartspectra-lan' ||
      this.mode === 'browser-camera';
    if (isCameraMode) {
      signal = input.liveSignal ?? {
        ...this.lastSignal,
        timestampMs: nowMs,
        qualityOk: false,
        qualityHint: 'Waiting for camera signal...',
        breathingCalmScore: 0,
      };
    } else if (this.mode === 'web-replay') {
      this.lastReplayTime += dt;
      signal = createSampleReplaySample(this.lastReplayTime);
      if (signal.breathingTrace !== null) {
        this.manualBreathing.push(nowMs, signal.breathingTrace);
      }
    } else {
      // Smooth manual fake-sleep breathing wave driven by hold/release control
      const targetBreath = input.manualInhaling ? 0.85 : -0.7;
      const rate = input.manualInhaling ? 0.0028 : 0.0022;
      this.manualBreathValue += (targetBreath - this.manualBreathValue) * Math.min(1, dt * rate * 1.45);
      // Add subtle realistic drift only while actively breathing control is held/released
      const waveSample = this.manualBreathValue;
      this.manualBreathing.push(nowMs, waveSample);
      const evalBreath = this.manualBreathing.evaluate(nowMs);
      const eyesClosed = Boolean(input.manualEyesClosed);
      const talking = Boolean(input.manualTalking);
      const pulseBpm = Math.round(70 + (this.santaState === 'INSPECTING' ? 6 : 0) + (this.suspicion * 14));

      signal = {
        timestampMs: nowMs,
        qualityOk: true,
        qualityHint: 'Manual Controls Ready',
        eyesClosed,
        eyeOpenness: eyesClosed ? 0.04 : 0.92,
        blinking: false,
        talking,
        breathingTrace: waveSample,
        breathingRateBpm: evalBreath.estimatedRateBpm,
        breathingCalmScore: eyesClosed ? evalBreath.score : evalBreath.score * 0.35,
        pulseBpm,
        pulseBaselineBpm: 70,
        pulseDelta: pulseBpm - 70,
      };
    }

    if (input.micTalking) {
      signal = { ...signal, talking: true };
    }
    this.lastSignal = signal;

    // Gentle heartbeat tick timing during tense states
    if (
      (this.santaState === 'SUSPICIOUS' || this.santaState === 'INSPECTING') &&
      signal.pulseBpm &&
      nowMs - this.lastHeartbeatMs >= 60000 / Math.max(55, Math.min(125, signal.pulseBpm))
    ) {
      this.lastHeartbeatMs = nowMs;
      this.callbacks.onHeartbeat?.();
    }

    // Advance state machine
    if (this.santaState === 'CALIBRATING') {
      if (signal.qualityOk) {
        this.calibratedMs += dt;
        const remain = Math.max(0, Math.ceil((this.calibrationTargetMs - this.calibratedMs) / 1000));
        this.statusMessage = 'Locking in your signal...';
        this.subMessage = remain > 0 ? `Hold steady for ${remain}s.` : 'Ready!';
        if (this.calibratedMs >= this.calibrationTargetMs) {
          this.transitionTo('ENTERING');
          this.nextPhaseDurationMs = 5500;
          this.statusMessage = 'Santa is coming down the chimney...';
          this.subMessage = 'Peek while he sets up. Shut your eyes when sleigh bells chime!';
        }
      } else {
        this.statusMessage = 'Camera signal paused';
        this.subMessage = signal.qualityHint || 'Center your face and shoulders in soft light.';
      }
      return this.buildSnapshot(signal);
    }

    if (
      this.santaState === 'IDLE' ||
      this.santaState === 'DROPPED_GIFT' ||
      this.santaState === 'CAUGHT'
    ) {
      return this.buildSnapshot(signal);
    }

    // Astra's safety rule: pause timer & suspicion when live signal quality drops
    const isLiveMode =
      this.mode === 'smartspectra-local' ||
      this.mode === 'smartspectra-lan' ||
      this.mode === 'browser-camera';
    if (isLiveMode && !signal.qualityOk) {
      this.pausedByQuality = true;
      this.statusMessage = 'Signal paused: adjust position or lighting';
      this.subMessage = signal.qualityHint || 'No penalty while waiting for a clean signal.';
      return this.buildSnapshot(signal);
    }
    this.pausedByQuality = false;

    this.santaStateElapsedMs += dt;
    this.roundElapsedMs += dt;

    // Gentle passive delivery progress while Santa is in the room
    const baseRate =
      this.santaState === 'UNPACKING'
        ? !signal.eyesClosed && !signal.talking
          ? 0.015
          : 0.009
        : this.santaState === 'INSPECTING'
          ? 0.014
          : 0.009;
    const trustBonus = signal.eyesClosed && !signal.talking ? 0.006 * signal.breathingCalmScore : 0;
    this.deliveryProgress = Math.min(1, this.deliveryProgress + (baseRate + trustBonus) * (dt / 1000));

    // Talking always raises suspicion lightly even when Santa unpacks
    if (signal.talking) {
      const talkRate = this.santaState === 'INSPECTING' ? 0.42 : 0.22;
      this.suspicion = Math.min(1, this.suspicion + talkRate * (dt / 1000));
      if (this.santaState === 'UNPACKING') {
        this.statusMessage = 'Shhh! Did you just giggle?';
        this.subMessage = 'Stay quiet so Santa keeps unpacking.';
      }
    }

    if (this.santaState === 'ENTERING') {
      if (this.santaStateElapsedMs >= this.nextPhaseDurationMs) {
        this.transitionTo('UNPACKING');
        this.nextPhaseDurationMs = 7500;
        this.statusMessage = 'Safe to peek!';
        this.subMessage = 'Santa is sorting gifts by the tree. Slow breaths build Sleep Trust.';
      }
    } else if (this.santaState === 'UNPACKING') {
      // Risk-reward: peeking while Santa's back is turned builds Peek Bonus & live points!
      if (!signal.eyesClosed && !signal.talking) {
        if (!this.wasPeeking) {
          this.peekCount += 1;
        }
        this.wasPeeking = true;
        this.peekScore = Math.min(1, this.peekScore + 0.075 * (dt / 1000));
        this.peekPts += 120 * (dt / 1000);
        if (nowMs - this.lastPeekPopupMs >= 900) {
          this.lastPeekPopupMs = nowMs;
          this.emitPopup('+100 PEEK!', '#ffe285', 0.72, 0.56);
        }
        this.suspicion = Math.max(0, this.suspicion - 0.06 * (dt / 1000));
        this.updateGiftTier();
        this.statusMessage = 'Peeking! Spotting bigger gifts (+100)';
        this.subMessage = 'Watch Santa unpack! Snap eyes shut when sleigh bells ring.';
      } else if (signal.eyesClosed && !signal.talking) {
        this.wasPeeking = false;
        this.suspicion = Math.max(0, this.suspicion - 0.14 * (dt / 1000));
        this.statusMessage = 'Safe to peek! Open eyes to score points';
        this.subMessage = 'Keep them shut all night and you will only get Cozy Socks!';
      }

      if (this.santaStateElapsedMs >= this.nextPhaseDurationMs) {
        this.wasPeeking = false;
        this.clutchAwardedThisTurn = false;
        this.transitionTo('SUSPICIOUS');
        this.nextPhaseDurationMs = 1750;
        this.statusMessage = 'Hm...? Sleigh bells!';
        this.subMessage = 'Santa is turning around. SHUT YOUR EYES now!';
      }
    } else if (this.santaState === 'SUSPICIOUS') {
      // Reward crisp reflex when shutting eyes during the bell warning!
      if (signal.eyesClosed && !signal.talking) {
        if (!this.clutchAwardedThisTurn) {
          this.clutchAwardedThisTurn = true;
          this.clutchPts += 150;
          this.emitPopup('+150 CLUTCH!', '#8ad4ff', 0.52, 0.62);
        }
        this.gainTrust(0.055 * (dt / 1000), nowMs);
      }
      // Fair 1.75s warning window before Santa sweeps the lantern
      if (this.santaStateElapsedMs >= this.nextPhaseDurationMs) {
        this.inspectionCount += 1;
        this.transitionTo('INSPECTING');
        this.nextPhaseDurationMs = 3900 + Math.min(1800, this.inspectionCount * 350);
        if (signal.eyesClosed && !signal.talking) {
          this.statusMessage = 'Hold it... stay asleep!';
          this.subMessage = 'Slow, deep exhales convince Santa you are out cold.';
        } else {
          this.statusMessage = 'WAIT! Eyes shut!';
          this.subMessage = 'Santa is checking the bed right now!';
        }
      }
    } else if (this.santaState === 'INSPECTING') {
      if (signal.eyesClosed && !signal.talking) {
        // Big reward for genuine slow fake-sleep breathing
        const calmBoost = Math.max(0.45, signal.breathingCalmScore);
        this.gainTrust(0.18 * calmBoost * (dt / 1000), nowMs);
        this.sleepPts += 160 * calmBoost * (dt / 1000);
        this.suspicion = Math.max(0, this.suspicion - 0.18 * (dt / 1000));
        this.statusMessage =
          signal.breathingCalmScore > 0.45
            ? 'Perfect fake snores! Zzz...'
            : 'Eyes shut! Slow down your breathing.';
        this.subMessage = 'Santa is convinced. Keep peeking safely between checks!';
      } else {
        const riseRate = signal.talking ? 0.48 : 0.34;
        this.suspicion = Math.min(1, this.suspicion + riseRate * (dt / 1000));
        this.statusMessage = signal.talking ? 'Hey! No giggling!' : 'Santa sees you peeking!';
        this.subMessage = 'Shut your eyes immediately to lower suspicion.';
      }

      if (this.suspicion < 1 && this.santaStateElapsedMs >= this.nextPhaseDurationMs) {
        this.transitionTo('UNPACKING');
        this.nextPhaseDurationMs = 6200 + Math.random() * 2000;
        this.statusMessage = 'Phew! He looked away.';
        this.subMessage = 'Quick peek allowed. Keep breathing slow to upgrade your gift!';
      }
    }

    if (this.suspicion > this.maxSuspicion) {
      this.maxSuspicion = this.suspicion;
    }

    // Check loss condition
    if (this.suspicion >= 1) {
      this.caughtReason = signal.talking
        ? 'A midnight giggle gave you away!'
        : 'Santa caught you peeking under the covers!';
      this.giftTier = 0;
      this.statusMessage = 'Busted! Up the chimney he goes...';
      this.subMessage = this.caughtReason;
      this.transitionTo('CAUGHT');
      return this.buildSnapshot(signal);
    }

    // Check victory condition
    if (this.deliveryProgress >= 1 || this.roundElapsedMs >= this.roundDurationMs) {
      this.deliveryProgress = 1;
      this.updateGiftTier();
      this.giftBonus = this.giftTier === 3 ? 1500 : this.giftTier === 2 ? 800 : 300;
      this.quietBonus = this.maxSuspicion < 0.35 ? 400 : 0;
      this.roundsWon += 1;
      if (this.giftTier > this.bestGiftTier) {
        this.bestGiftTier = this.giftTier;
      }
      if (this.peekScore < 0.25) {
        this.caughtReason =
          'You actually fell asleep! Peek while Santa looks away to unlock the Train and Golden Box.';
        this.statusMessage = 'Fast asleep! Cozy Socks only...';
      } else {
        this.caughtReason = null;
        this.statusMessage = 'Santa dropped your gift!';
      }
      this.subMessage = 'Wait until morning to unwrap it... Merry Christmas!';
      this.transitionTo('DROPPED_GIFT');
    }

    return this.buildSnapshot(signal);
  }

  private emitPopup(text: string, color: string, xFrac: number, yFrac: number): void {
    this.popupSeq += 1;
    this.latestPopup = { id: this.popupSeq, text, color, xFrac, yFrac };
  }

  private gainTrust(amount: number, nowMs: number): void {
    this.sleepTrust = Math.min(1, this.sleepTrust + amount);
    if (nowMs - this.lastZzzEmitMs >= 1800 && amount > 0.0008) {
      this.lastZzzEmitMs = nowMs;
      this.zzzEvents += 1;
      this.emitPopup('+120 ZZZ!', '#88f0c8', 0.3, 0.72);
      this.callbacks.onExhaleReward?.();
    }
    this.updateGiftTier();
  }

  private updateGiftTier(): void {
    // Both daring peeking (while back turned) AND fake-sleep trust (when inspected) are required!
    const nextTier: GiftTier =
      this.peekScore >= 0.65 && this.sleepTrust >= 0.65
        ? 3
        : this.peekScore >= 0.3 && this.sleepTrust >= 0.3
          ? 2
          : 1;
    if (nextTier !== this.giftTier) {
      this.giftTier = nextTier;
      this.callbacks.onGiftTierChange?.(nextTier);
    }
  }

  private transitionTo(next: SantaState): void {
    const prev = this.santaState;
    if (prev === next) return;
    this.santaState = next;
    this.santaStateElapsedMs = 0;
    this.callbacks.onSantaStateChange?.(next, prev);
  }

  private buildSnapshot(signal: SignalSample): GameSnapshot {
    const history =
      this.mode === 'web-manual' || this.mode === 'web-replay'
        ? this.manualBreathing.getHistory(96)
        : [];
    const scoreBreakdown: ScoreBreakdown = {
      peekPts: Math.round(this.peekPts),
      sleepPts: Math.round(this.sleepPts),
      clutchPts: Math.round(this.clutchPts),
      giftBonus: Math.round(this.giftBonus),
      quietBonus: Math.round(this.quietBonus),
    };
    const score =
      scoreBreakdown.peekPts +
      scoreBreakdown.sleepPts +
      scoreBreakdown.clutchPts +
      scoreBreakdown.giftBonus +
      scoreBreakdown.quietBonus;

    return {
      mode: this.mode,
      santaState: this.santaState,
      santaStateElapsedMs: this.santaStateElapsedMs,
      roundElapsedMs: this.roundElapsedMs,
      roundDurationMs: this.roundDurationMs,
      deliveryProgress: this.deliveryProgress,
      sleepTrust: this.sleepTrust,
      peekScore: this.peekScore,
      peekCount: this.peekCount,
      suspicion: this.suspicion,
      score,
      scoreBreakdown,
      latestPopup: this.latestPopup,
      giftTier: this.giftTier,
      pausedByQuality: this.pausedByQuality,
      statusMessage: this.statusMessage,
      subMessage: this.subMessage,
      signal,
      waveformHistory: history,
      zzzEvents: this.zzzEvents,
      caughtReason: this.caughtReason,
      calibratedSeconds: this.calibratedMs / 1000,
      calibrationTargetSeconds: this.calibrationTargetMs / 1000,
      bestGiftTier: this.bestGiftTier,
      roundsWon: this.roundsWon,
    };
  }
}
