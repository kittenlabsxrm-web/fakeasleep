import { describe, expect, it } from 'vitest';
import {
  BreathingCalmTracker,
  FakeAsleepEngine,
  LEFT_EYE_IDX,
  LiveSignalNormalizer,
  RIGHT_EYE_IDX,
  computeEyeAspectRatio,
  computeMeanEARFromLandmarks,
  type Point2D,
} from '../src/game/signalEngine.ts';
import type { RawNormalizedPayload } from '../src/game/types.ts';
import { pickGiftForTier } from '../src/game/gifts.ts';

function makeLandmarksWithEyeRatio(verticalGap: number): Point2D[] {
  const pts: Point2D[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  const setEye = (idx: readonly number[], cx: number) => {
    pts[idx[0]] = { x: cx - 0.04, y: 0.4 };
    pts[idx[3]] = { x: cx + 0.04, y: 0.4 };
    pts[idx[1]] = { x: cx - 0.015, y: 0.4 - verticalGap };
    pts[idx[2]] = { x: cx + 0.015, y: 0.4 - verticalGap };
    pts[idx[5]] = { x: cx - 0.015, y: 0.4 + verticalGap };
    pts[idx[4]] = { x: cx + 0.015, y: 0.4 + verticalGap };
  };
  setEye(LEFT_EYE_IDX, 0.4);
  setEye(RIGHT_EYE_IDX, 0.6);
  return pts;
}

describe('Eye Aspect Ratio (EAR)', () => {
  it('distinguishes open eyes from shut eyes cleanly', () => {
    const open = computeMeanEARFromLandmarks(makeLandmarksWithEyeRatio(0.015));
    const shut = computeMeanEARFromLandmarks(makeLandmarksWithEyeRatio(0.002));
    expect(open).not.toBeNull();
    expect(shut).not.toBeNull();
    expect((open ?? 0) > 0.3).toBe(true);
    expect((shut ?? 1) < 0.08).toBe(true);
  });

  it('returns null when eye contour is degenerate', () => {
    const zero = Array.from({ length: 6 }, () => ({ x: 0.5, y: 0.5 }));
    expect(computeEyeAspectRatio(zero)).toBeNull();
  });
});

describe('BreathingCalmTracker (anti-flatline rule)', () => {
  it('returns score 0 and isFlatline=true for a flat or lost signal', () => {
    const tracker = new BreathingCalmTracker(0.08);
    for (let t = 0; t <= 8000; t += 100) {
      tracker.push(t, 0.01);
    }
    const res = tracker.evaluate(8000);
    expect(res.isFlatline).toBe(true);
    expect(res.score).toBe(0);
  });

  it('rewards slow deep fake-sleep rhythmic breathing', () => {
    const tracker = new BreathingCalmTracker(0.08);
    // ~9 breaths/min (0.15 Hz), generous amplitude 0.65
    for (let t = 0; t <= 9500; t += 100) {
      tracker.push(t, Math.sin((t / 1000) * Math.PI * 2 * 0.15) * 0.65);
    }
    const res = tracker.evaluate(9500);
    expect(res.isFlatline).toBe(false);
    expect(res.score).toBeGreaterThan(0.7);
    expect(res.estimatedRateBpm).toBeGreaterThan(6);
    expect(res.estimatedRateBpm).toBeLessThan(13);
  });
});

describe('LiveSignalNormalizer debounce', () => {
  it('ignores quick natural blink (<200ms) and detects deliberate eye closure', () => {
    const norm = new LiveSignalNormalizer();
    const base: Omit<RawNormalizedPayload, 'timestampMs' | 'eyesClosed'> = {
      source: 'smartspectra-local',
      qualityOk: true,
      qualityHint: 'Ready',
      eyeOpenness: 0.05,
      blinking: true,
      talking: false,
      breathingTrace: 0.1,
      breathingRateBpm: 10,
      pulseBpm: 72,
    };

    const s1 = norm.ingest({ ...base, timestampMs: 1000, eyesClosed: true });
    expect(s1.eyesClosed).toBe(false);

    const s2 = norm.ingest({ ...base, timestampMs: 1120, eyesClosed: true });
    expect(s2.eyesClosed).toBe(false);

    const s3 = norm.ingest({ ...base, timestampMs: 1250, eyesClosed: true });
    expect(s3.eyesClosed).toBe(true);

    const s4 = norm.ingest({ ...base, timestampMs: 1300, eyesClosed: false, blinking: false });
    expect(s4.eyesClosed).toBe(false);
  });

  it('sets breathingCalmScore to 0 when qualityOk is false', () => {
    const norm = new LiveSignalNormalizer();
    let last = norm.ingest({
      source: 'smartspectra-local',
      timestampMs: 0,
      qualityOk: false,
      qualityHint: 'Too dark',
      eyesClosed: true,
      eyeOpenness: 0.04,
      blinking: false,
      talking: false,
      breathingTrace: 0.5,
      breathingRateBpm: 9,
      pulseBpm: 70,
    });
    expect(last.breathingCalmScore).toBe(0);
    expect(last.qualityOk).toBe(false);
  });
});

describe('FakeAsleepEngine gameplay invariants', () => {
  it('pauses suspicion and timer when live camera signal quality drops', () => {
    const engine = new FakeAsleepEngine();
    engine.setMode('smartspectra-local');
    engine.startRound({ skipCalibration: true });

    // Advance into INSPECTING with good signal
    const goodSignal = {
      timestampMs: 0,
      qualityOk: true,
      qualityHint: 'Ready',
      eyesClosed: false,
      eyeOpenness: 0.9,
      blinking: false,
      talking: false,
      breathingTrace: 0.2,
      breathingRateBpm: 10,
      breathingCalmScore: 0.5,
      pulseBpm: 72,
      pulseBaselineBpm: 72,
      pulseDelta: 0,
    };

    let t = 0;
    let snap = engine.step(50, t, { liveSignal: goodSignal });
    while (snap.santaState !== 'INSPECTING' && t < 30000) {
      t += 100;
      snap = engine.step(100, t, {
        liveSignal: { ...goodSignal, timestampMs: t, eyesClosed: snap.santaState === 'SUSPICIOUS' },
      });
    }
    expect(snap.santaState).toBe('INSPECTING');
    const suspBeforeDrop = snap.suspicion;
    const elapsedBeforeDrop = snap.roundElapsedMs;

    // Now drop camera quality while eyes open: MUST pause, never penalize
    for (let i = 0; i < 20; i++) {
      t += 100;
      snap = engine.step(100, t, {
        liveSignal: { ...goodSignal, timestampMs: t, qualityOk: false, qualityHint: 'No face found' },
      });
    }
    expect(snap.pausedByQuality).toBe(true);
    expect(snap.suspicion).toBe(suspBeforeDrop);
    expect(snap.roundElapsedMs).toBe(elapsedBeforeDrop);
  });

  it('caps reward at Tier 1 Socks when player keeps eyes shut all night', () => {
    const engine = new FakeAsleepEngine();
    engine.setMode('web-manual');
    engine.startRound();

    let t = 0;
    let snap = engine.step(50, t, { manualEyesClosed: true, manualInhaling: true });
    while (snap.santaState !== 'DROPPED_GIFT' && t < 90000) {
      t += 80;
      const inhaling = Math.floor(t / 3500) % 2 === 0;
      snap = engine.step(80, t, { manualEyesClosed: true, manualInhaling: inhaling });
    }
    expect(snap.santaState).toBe('DROPPED_GIFT');
    expect(snap.peekScore).toBe(0);
    expect(snap.giftTier).toBe(1);
    expect(snap.caughtReason).toMatch(/fell asleep/i);
  });

  it('awards Tier 3 Golden Box when player peeks during unpacking and fake-sleeps on checks', () => {
    const engine = new FakeAsleepEngine();
    engine.setMode('web-manual');
    engine.startRound();

    let t = 0;
    let snap = engine.step(50, t, { manualEyesClosed: false, manualInhaling: true });
    while (snap.santaState !== 'DROPPED_GIFT' && t < 90000) {
      t += 80;
      const shouldShut = snap.santaState === 'SUSPICIOUS' || snap.santaState === 'INSPECTING';
      const inhaling = Math.floor(t / 3200) % 2 === 0;
      snap = engine.step(80, t, { manualEyesClosed: shouldShut, manualInhaling: inhaling });
    }
    expect(snap.santaState).toBe('DROPPED_GIFT');
    expect(snap.peekScore).toBeGreaterThanOrEqual(0.65);
    expect(snap.sleepTrust).toBeGreaterThanOrEqual(0.65);
    expect(snap.giftTier).toBe(3);
  });

  it('triggers rapid talking detection at 80ms and raises suspicion on mic giggles', () => {
    const norm = new LiveSignalNormalizer();
    const base = {
      source: 'smartspectra-local' as const,
      qualityOk: true,
      qualityHint: 'Ready',
      eyesClosed: true,
      eyeOpenness: 0.05,
      blinking: false,
      breathingTrace: 0.2,
      breathingRateBpm: 9,
      pulseBpm: 72,
    };
    expect(norm.ingest({ ...base, timestampMs: 100, talking: true }).talking).toBe(false);
    expect(norm.ingest({ ...base, timestampMs: 190, talking: true }).talking).toBe(true);

    const engine = new FakeAsleepEngine();
    engine.setMode('web-manual');
    engine.startRound();
    let t = 0;
    let snap = engine.step(50, t, { manualEyesClosed: true, micTalking: false });
    while (snap.santaState !== 'INSPECTING' && t < 30000) {
      t += 100;
      snap = engine.step(100, t, { manualEyesClosed: true, micTalking: false });
    }
    const before = snap.suspicion;
    snap = engine.step(100, t + 100, { manualEyesClosed: true, micTalking: true });
    expect(snap.signal.talking).toBe(true);
    expect(snap.suspicion).toBeGreaterThan(before);
  });

  it('picks uncollected Tier 3 gifts first for the holiday shelf', () => {
    const g1 = pickGiftForTier(3, ['silent-keeb', 'space-cat', 'cocoa-mug']);
    expect(g1.id).toBe('sleep-medal');
    const g0 = pickGiftForTier(0);
    expect(g0.id).toBe('coal');
  });

  it('scores peeking, clutch shut-eye reflex, and rewards Tier 3 far above sleeping all night', () => {
    const runRound = (strategy: 'all-asleep' | 'master') => {
      const engine = new FakeAsleepEngine();
      engine.setMode('web-manual');
      engine.startRound();
      let t = 0;
      let snap = engine.step(50, t, { manualEyesClosed: strategy === 'all-asleep', manualInhaling: true });
      while (snap.santaState !== 'DROPPED_GIFT' && t < 90000) {
        t += 80;
        const eyesClosed =
          strategy === 'all-asleep'
            ? true
            : snap.santaState === 'SUSPICIOUS' || snap.santaState === 'INSPECTING';
        const inhaling = Math.floor(t / 3200) % 2 === 0;
        snap = engine.step(80, t, { manualEyesClosed: eyesClosed, manualInhaling: inhaling });
      }
      return snap;
    };

    const sleepy = runRound('all-asleep');
    const master = runRound('master');
    expect(master.scoreBreakdown.peekPts).toBeGreaterThan(0);
    expect(master.scoreBreakdown.clutchPts).toBeGreaterThanOrEqual(150);
    expect(master.scoreBreakdown.giftBonus).toBe(1500);
    expect(master.score).toBeGreaterThan(sleepy.score + 1200);
  });

  it('awards Tier 0 Coal when CAUGHT even after building sleepTrust >= 0.4', () => {
    const engine = new FakeAsleepEngine();
    engine.setMode('web-manual');
    engine.startRound();

    let t = 0;
    let snap = engine.step(80, t, { manualEyesClosed: true, manualInhaling: true });
    while (snap.sleepTrust < 0.45 && t < 60000) {
      t += 80;
      const shouldShut = snap.santaState === 'SUSPICIOUS' || snap.santaState === 'INSPECTING';
      const inhaling = Math.floor(t / 3000) % 2 === 0;
      snap = engine.step(80, t, { manualEyesClosed: shouldShut, manualInhaling: inhaling });
    }
    expect(snap.sleepTrust).toBeGreaterThanOrEqual(0.4);

    // Deliberately keep eyes open and giggle during inspection until CAUGHT
    while (snap.santaState !== 'CAUGHT' && t < 90000) {
      t += 80;
      snap = engine.step(80, t, { manualEyesClosed: false, manualTalking: true });
    }
    expect(snap.santaState).toBe('CAUGHT');
    expect(snap.giftTier).toBe(0);
  });

  it('pauses suspicion and timer when live camera signal is null or expired', () => {
    const engine = new FakeAsleepEngine();
    engine.setMode('browser-camera');
    engine.startRound({ skipCalibration: true });

    const goodSignal = {
      timestampMs: 0,
      qualityOk: true,
      qualityHint: 'Ready',
      eyesClosed: false,
      eyeOpenness: 0.9,
      blinking: false,
      talking: false,
      breathingTrace: 0.2,
      breathingRateBpm: 10,
      breathingCalmScore: 0.5,
      pulseBpm: null,
      pulseBaselineBpm: null,
      pulseDelta: 0,
    };

    let t = 0;
    let snap = engine.step(80, t, { liveSignal: goodSignal });
    while (snap.santaState !== 'INSPECTING' && t < 30000) {
      t += 100;
      snap = engine.step(100, t, {
        liveSignal: { ...goodSignal, timestampMs: t, eyesClosed: snap.santaState === 'SUSPICIOUS' },
      });
    }
    expect(snap.santaState).toBe('INSPECTING');
    const suspBefore = snap.suspicion;
    const elapsedBefore = snap.roundElapsedMs;

    for (let i = 0; i < 20; i++) {
      t += 100;
      snap = engine.step(100, t, { liveSignal: null });
    }
    expect(snap.pausedByQuality).toBe(true);
    expect(snap.suspicion).toBe(suspBefore);
    expect(snap.roundElapsedMs).toBe(elapsedBefore);
  });
});
