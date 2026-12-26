import type { SantaState } from './types.ts';

interface MelodyStep {
  note: number | null; // MIDI note or rest
  durBeats: number;
  chord?: number[];
  bell?: boolean; // crisp sleigh-bell shimmer on beat
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Recognizable public-domain Christmas songs medley (bright celesta + bells + pad):
 * 1) Jingle Bells chorus (C major)
 * 2) We Wish You a Merry Christmas (F major)
 * 3) Silent Night lullaby motif (F major)
 */
const JINGLE_BELLS: readonly MelodyStep[] = [
  // Jin-gle bells, jin-gle bells
  { note: 64, durBeats: 1, chord: [48, 55, 60], bell: true },
  { note: 64, durBeats: 1 },
  { note: 64, durBeats: 2, bell: true },
  { note: 64, durBeats: 1, chord: [48, 55, 60], bell: true },
  { note: 64, durBeats: 1 },
  { note: 64, durBeats: 2, bell: true },
  // Jin-gle all the way
  { note: 64, durBeats: 1, chord: [48, 55, 60], bell: true },
  { note: 67, durBeats: 1 },
  { note: 60, durBeats: 1.5, bell: true },
  { note: 62, durBeats: 0.5 },
  { note: 64, durBeats: 4, bell: true },
  // Oh what fun it is to ride
  { note: 65, durBeats: 1, chord: [53, 57, 60], bell: true },
  { note: 65, durBeats: 1 },
  { note: 65, durBeats: 1.5, bell: true },
  { note: 65, durBeats: 0.5 },
  { note: 65, durBeats: 1, chord: [48, 55, 60], bell: true },
  { note: 64, durBeats: 1 },
  { note: 64, durBeats: 1, bell: true },
  { note: 64, durBeats: 0.5 },
  { note: 64, durBeats: 0.5 },
  // In a one-horse open sleigh!
  { note: 64, durBeats: 1, chord: [50, 57, 62], bell: true },
  { note: 62, durBeats: 1 },
  { note: 62, durBeats: 1, bell: true },
  { note: 64, durBeats: 1 },
  { note: 62, durBeats: 2, chord: [55, 59, 62], bell: true },
  { note: 67, durBeats: 2, bell: true },
  // Repeat ending
  { note: 64, durBeats: 1, chord: [48, 55, 60], bell: true },
  { note: 64, durBeats: 1 },
  { note: 64, durBeats: 2, bell: true },
  { note: 64, durBeats: 1, chord: [48, 55, 60], bell: true },
  { note: 64, durBeats: 1 },
  { note: 64, durBeats: 2, bell: true },
  { note: 64, durBeats: 1, bell: true },
  { note: 67, durBeats: 1 },
  { note: 60, durBeats: 1.5, bell: true },
  { note: 62, durBeats: 0.5 },
  { note: 64, durBeats: 4, chord: [48, 55, 60], bell: true },
  { note: 65, durBeats: 1, chord: [53, 57, 60], bell: true },
  { note: 65, durBeats: 1 },
  { note: 65, durBeats: 1.5, bell: true },
  { note: 65, durBeats: 0.5 },
  { note: 65, durBeats: 1, chord: [48, 55, 60], bell: true },
  { note: 64, durBeats: 1 },
  { note: 64, durBeats: 1, bell: true },
  { note: 64, durBeats: 0.5 },
  { note: 64, durBeats: 0.5 },
  { note: 67, durBeats: 1, chord: [55, 59, 62], bell: true },
  { note: 67, durBeats: 1 },
  { note: 65, durBeats: 1, bell: true },
  { note: 62, durBeats: 1 },
  { note: 60, durBeats: 3, chord: [48, 55, 60], bell: true },
  { note: null, durBeats: 1 },
];

const MERRY_CHRISTMAS: readonly MelodyStep[] = [
  // We wish you a Mer-ry Christ-mas
  { note: 60, durBeats: 1, bell: true },
  { note: 65, durBeats: 1, chord: [53, 57, 60], bell: true },
  { note: 65, durBeats: 0.5 },
  { note: 67, durBeats: 0.5 },
  { note: 65, durBeats: 0.5 },
  { note: 64, durBeats: 0.5 },
  { note: 62, durBeats: 1, chord: [50, 58, 62], bell: true },
  { note: 62, durBeats: 1 },
  // We wish you a Mer-ry Christ-mas
  { note: 62, durBeats: 1, bell: true },
  { note: 67, durBeats: 1, chord: [55, 59, 62], bell: true },
  { note: 67, durBeats: 0.5 },
  { note: 69, durBeats: 0.5 },
  { note: 67, durBeats: 0.5 },
  { note: 65, durBeats: 0.5 },
  { note: 64, durBeats: 1, chord: [48, 55, 60], bell: true },
  { note: 60, durBeats: 1 },
  // We wish you a Mer-ry Christ-mas
  { note: 60, durBeats: 1, bell: true },
  { note: 69, durBeats: 1, chord: [53, 57, 60], bell: true },
  { note: 69, durBeats: 0.5 },
  { note: 70, durBeats: 0.5 },
  { note: 69, durBeats: 0.5 },
  { note: 67, durBeats: 0.5 },
  { note: 65, durBeats: 1, chord: [50, 58, 62], bell: true },
  { note: 62, durBeats: 1 },
  // And a Hap-py New Year!
  { note: 60, durBeats: 0.5 },
  { note: 60, durBeats: 0.5 },
  { note: 62, durBeats: 1, chord: [50, 58, 62], bell: true },
  { note: 67, durBeats: 1, chord: [52, 58, 60] },
  { note: 64, durBeats: 1, bell: true },
  { note: 65, durBeats: 2.5, chord: [53, 57, 60], bell: true },
  { note: null, durBeats: 1.5 },
];

const SILENT_NIGHT: readonly MelodyStep[] = [
  { note: 65, durBeats: 1.5, chord: [53, 57, 60] },
  { note: 67, durBeats: 0.5 },
  { note: 65, durBeats: 1.0 },
  { note: 62, durBeats: 2.5 },
  { note: 65, durBeats: 1.5, chord: [53, 57, 60] },
  { note: 67, durBeats: 0.5 },
  { note: 65, durBeats: 1.0 },
  { note: 62, durBeats: 2.5 },
  { note: 72, durBeats: 1.8, chord: [55, 60, 64], bell: true },
  { note: 72, durBeats: 0.8 },
  { note: 69, durBeats: 2.4, chord: [53, 57, 60] },
  { note: 70, durBeats: 1.8, chord: [50, 58, 62] },
  { note: 70, durBeats: 0.8 },
  { note: 65, durBeats: 2.4, chord: [53, 57, 60] },
  { note: null, durBeats: 1.0 },
];

const MEDLEY: readonly MelodyStep[] = [
  ...JINGLE_BELLS,
  ...MERRY_CHRISTMAS,
  ...SILENT_NIGHT,
];

/**
 * Procedural Christmas songs BGM + dynamic tension & celebration SFX engine.
 */
export class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private fireGain: GainNode | null = null;
  private fireSource: AudioBufferSourceNode | null = null;
  private muted = false;
  private unlocked = false;
  private crackleTimer: number | null = null;
  private bgmTimer: number | null = null;
  private mood: SantaState = 'IDLE';
  private stepIdx = 0;
  private victoryIdx = 0;
  private nextNoteTime = 0;
  private suspenseStep = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setGameMood(state: SantaState): void {
    if (this.mood === state) return;
    this.mood = state;
    if (state === 'DROPPED_GIFT') {
      this.victoryIdx = 0;
    }
    if (!this.bgmGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (state === 'SUSPICIOUS') {
      this.bgmGain.gain.setTargetAtTime(0.3, now, 0.2);
    } else if (state === 'INSPECTING') {
      this.bgmGain.gain.setTargetAtTime(0.18, now, 0.25);
    } else if (state === 'CAUGHT') {
      this.bgmGain.gain.setTargetAtTime(0.18, now, 0.15);
    } else if (state === 'DROPPED_GIFT') {
      this.bgmGain.gain.setTargetAtTime(1.0, now, 0.2);
    } else {
      this.bgmGain.gain.setTargetAtTime(0.9, now, 0.35);
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;

    // On iOS Safari (iOS 17+), switch audio session to 'playback' so game BGM
    // still plays cleanly even when the iPhone Silent Mode ring switch is on.
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // ignore on browsers without audioSession API
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.78;
      this.masterGain.connect(this.compressor);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.9;
      this.bgmGain.connect(this.masterGain);

      this.ctx.addEventListener?.('statechange', () => {
        if (!this.muted && this.ctx && this.ctx.state !== 'running') {
          void this.ctx.resume().catch(() => {});
        }
      });
    }

    // Handle both 'suspended' and iOS Safari's 'interrupted' state after getUserMedia()
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
    }

    // Play a 1-frame silent buffer to wake iOS Safari hardware audio output
    try {
      const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }

    if (!this.unlocked) {
      this.unlocked = true;
      this.startFireplaceBed();
      this.startMusicScheduler();
    } else if (this.nextNoteTime < this.ctx.currentTime - 0.5) {
      this.nextNoteTime = this.ctx.currentTime + 0.06;
    }
  }

  public dispose(): void {
    if (this.crackleTimer !== null) {
      window.clearInterval(this.crackleTimer);
      this.crackleTimer = null;
    }
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    try {
      this.fireSource?.stop();
    } catch {
      // ignore
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }

  public setFireIntensity(intensity: number): void {
    if (!this.fireGain || !this.ctx) return;
    const clamped = Math.max(0.04, Math.min(0.16, 0.055 + intensity * 0.08));
    this.fireGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.25);
  }

  private startMusicScheduler(): void {
    if (!this.ctx) return;
    this.nextNoteTime = this.ctx.currentTime + 0.06;

    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || !this.bgmGain || this.ctx.state !== 'running') return;
      if (this.nextNoteTime < this.ctx.currentTime - 0.5) {
        this.nextNoteTime = this.ctx.currentTime + 0.06;
      }
      const horizon = this.ctx.currentTime + 0.35;
      while (this.nextNoteTime < horizon) {
        if (this.mood === 'SUSPICIOUS' || this.mood === 'INSPECTING') {
          this.playSuspenseTick(this.nextNoteTime, this.suspenseStep);
          this.suspenseStep = (this.suspenseStep + 1) % 8;
          this.nextNoteTime += this.mood === 'SUSPICIOUS' ? 0.34 : 0.44;
        } else if (this.mood === 'DROPPED_GIFT') {
          const step = MERRY_CHRISTMAS[this.victoryIdx % MERRY_CHRISTMAS.length];
          this.victoryIdx = (this.victoryIdx + 1) % MERRY_CHRISTMAS.length;
          this.scheduleStep(step, 0.34, 0.145);
        } else {
          const step = MEDLEY[this.stepIdx % MEDLEY.length];
          this.stepIdx = (this.stepIdx + 1) % MEDLEY.length;
          this.scheduleStep(step, 0.36, 0.125);
        }
      }
    }, 80);
  }

  private scheduleStep(step: MelodyStep, beatSec: number, gainPeak: number): void {
    if (step.chord) {
      this.playWarmPad(step.chord, this.nextNoteTime, step.durBeats * beatSec * 1.9);
    }
    if (step.bell) {
      this.playSoftSleighShimmer(this.nextNoteTime);
    }
    if (step.note !== null) {
      this.playMusicBoxNote(step.note, this.nextNoteTime, step.durBeats * beatSec, gainPeak);
      // Sparkling octave doubling on longer beats for rich holiday music-box feel
      if (step.durBeats >= 1.5) {
        this.playMusicBoxNote(step.note + 12, this.nextNoteTime + 0.025, step.durBeats * beatSec * 0.85, gainPeak * 0.35);
      }
    }
    this.nextNoteTime += step.durBeats * beatSec;
  }

  private playSoftSleighShimmer(startTime: number): void {
    if (!this.ctx || !this.bgmGain) return;
    [3520, 4698].forEach((freq) => {
      if (!this.ctx || !this.bgmGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.011, startTime + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.08);
      osc.connect(gain);
      gain.connect(this.bgmGain);
      osc.start(startTime);
      osc.stop(startTime + 0.09);
    });
  }

  private playMusicBoxNote(midi: number, startTime: number, durSec: number, gainPeak = 0.125): void {
    if (!this.ctx || !this.bgmGain) return;
    const freq = midiToHz(midi);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.002, startTime);

    g1.gain.setValueAtTime(0.0001, startTime);
    g1.gain.linearRampToValueAtTime(gainPeak, startTime + 0.012);
    g1.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.32, durSec * 1.25));

    g2.gain.setValueAtTime(0.0001, startTime);
    g2.gain.linearRampToValueAtTime(gainPeak * 0.34, startTime + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.22, durSec * 0.72));

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(this.bgmGain);
    g2.connect(this.bgmGain);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + Math.max(0.36, durSec * 1.3));
    osc2.stop(startTime + Math.max(0.25, durSec * 0.78));
  }

  private playWarmPad(notes: number[], startTime: number, durSec: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 540;
    filter.connect(this.bgmGain);

    notes.forEach((m) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToHz(m), startTime);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.036, startTime + 0.22);
      gain.gain.linearRampToValueAtTime(0.025, startTime + Math.max(0.35, durSec - 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durSec + 0.16);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(startTime);
      osc.stop(startTime + durSec + 0.2);
    });
  }

  private playSuspenseTick(startTime: number, idx: number): void {
    if (!this.ctx || !this.masterGain) return;
    const pattern = [50, 53, 57, 55, 50, 52, 53, 49];
    const midi = pattern[idx % pattern.length];
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(midiToHz(midi), startTime);
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.11, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.22);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.24);
  }

  private startFireplaceBed(): void {
    if (!this.ctx || !this.masterGain) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 2.1;
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 300;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.055;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start();

    this.fireSource = source;
    this.fireGain = gain;

    this.crackleTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
      if (Math.random() < 0.28) {
        this.playCracklePop();
      }
    }, 420);
  }

  private playCracklePop(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(900 + Math.random() * 1400, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.018);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.018 + Math.random() * 0.018, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playSleighBellWarning(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [1975.5, 2489.0, 2959.96].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + idx * 0.09;
      [freq, freq * 2.02].forEach((partial, pIdx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(partial, start);
        const peak = pIdx === 0 ? 0.14 : 0.045;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(peak, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(start);
        osc.stop(start + 0.46);
      });
    });
  }

  public playFloorCreak(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.linearRampToValueAtTime(76, now + 0.24);
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    filter.Q.value = 4;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playExhaleSparkle(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [659.25, 987.77].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + i * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.06, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.36);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }

  public playGiftUpgrade(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + i * 0.06;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.68);
    });
  }

  public playUnwrapCelebration(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Playful ribbon pop
    const pop = this.ctx.createOscillator();
    const popGain = this.ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(180, now);
    pop.frequency.exponentialRampToValueAtTime(620, now + 0.09);
    popGain.gain.setValueAtTime(0.18, now);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    pop.connect(popGain);
    popGain.connect(this.masterGain);
    pop.start(now);
    pop.stop(now + 0.16);

    // Upward sparkling holiday harp arpeggio
    const arp = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0];
    arp.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + 0.06 + i * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.11, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.72);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.75);
    });

    // Warm celebratory applause shimmer (soft bandpass noise swell)
    try {
      const dur = 1.15;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, now + 0.12);
      bp.Q.value = 0.9;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now + 0.12);
      ng.gain.linearRampToValueAtTime(0.045, now + 0.28);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.12 + dur);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      noise.start(now + 0.12);
      noise.stop(now + 0.14 + dur);
    } catch {
      // ignore if audio buffer allocation unavailable
    }

    // Bright Cmaj9 holiday cheer resolution chord + sparkle bells
    const chord = [523.25, 659.25, 783.99, 987.77, 1174.66];
    chord.forEach((f) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + 0.44;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.048, start + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 1.25);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 1.3);
    });
    [2637.0, 3136.0, 3520.0].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + 0.42 + i * 0.11;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.03, start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  public playVictory(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Joyful rising C-major fanfare with warm bell overtones
    const notes = [
      { f: 523.25, t: 0.0, d: 0.22 },
      { f: 659.25, t: 0.09, d: 0.24 },
      { f: 783.99, t: 0.18, d: 0.26 },
      { f: 1046.5, t: 0.27, d: 0.46 },
      { f: 1318.5, t: 0.38, d: 0.62 },
      { f: 1567.98, t: 0.49, d: 0.85 },
    ];
    for (const n of notes) {
      const start = now + n.t;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n.d);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + n.d + 0.04);

      const chime = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(n.f * 2, start);
      cg.gain.setValueAtTime(0.0001, start);
      cg.gain.linearRampToValueAtTime(0.028, start + 0.008);
      cg.gain.exponentialRampToValueAtTime(0.0001, start + Math.min(0.32, n.d));
      chime.connect(cg);
      cg.connect(this.masterGain);
      chime.start(start);
      chime.stop(start + Math.min(0.36, n.d + 0.04));
    }

    // Glowing final C-major chord bloom
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + 0.5;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.045, start + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 1.15);
    });

    // Crisp sleigh-bell jingle shimmer
    [0.0, 0.14, 0.28, 0.49].forEach((offset) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + offset;
      [3520, 4698].forEach((freq) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(0.028, start + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(start);
        osc.stop(start + 0.16);
      });
    });
  }

  public playCaught(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [392.0, 311.13, 246.94].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + idx * 0.18;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 650;
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + (idx === 2 ? 0.55 : 0.22));
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.6);
    });
  }

  public playHeartbeatTick(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(72, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }
}
