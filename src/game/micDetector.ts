/**
 * On-device microphone giggle & voice detector using Web Audio API.
 * Strictly opt-in: never records, never stores, and never uploads audio.
 */
export interface MicSample {
  level: number; // 0..1 smoothed loudness for UI meter
  talking: boolean;
}

export class MicGiggleDetector {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Float32Array<ArrayBuffer> | null = null;
  private running = false;
  private noiseFloor = 0.012;
  private lastVoiceMs = -10000;
  private smoothLevel = 0;

  public isRunning(): boolean {
    return this.running;
  }

  public async start(): Promise<{ ok: boolean; error?: string }> {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) {
      return { ok: false, error: 'Microphone API unavailable in this browser.' };
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone permission denied.';
      return { ok: false, error: msg };
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.stop();
      return { ok: false, error: 'Web Audio API unavailable.' };
    }

    this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const source = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.25;
    source.connect(this.analyser);

    this.dataArray = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));
    this.noiseFloor = 0.012;
    this.smoothLevel = 0;
    this.lastVoiceMs = -10000;
    this.running = true;
    return { ok: true };
  }

  public stop(): void {
    this.running = false;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.analyser = null;
    this.dataArray = null;
    this.smoothLevel = 0;
    this.lastVoiceMs = -10000;
  }

  public sample(nowMs: number): MicSample {
    if (!this.running || !this.analyser || !this.dataArray) {
      return { level: 0, talking: false };
    }
    this.analyser.getFloatTimeDomainData(this.dataArray);
    let sumSq = 0;
    for (let i = 0; i < this.dataArray.length; i++) {
      const v = this.dataArray[i];
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this.dataArray.length);

    // Track quiet room floor slowly without letting speech raise it
    const threshold = Math.max(0.028, this.noiseFloor * 2.15);
    if (rms < threshold) {
      this.noiseFloor = this.noiseFloor * 0.96 + Math.min(0.04, rms) * 0.04;
    }

    const isLoud = rms > threshold;
    if (isLoud) {
      this.lastVoiceMs = nowMs;
    }
    const talking = isLoud || nowMs - this.lastVoiceMs < 280;
    const visualTarget = Math.min(1, rms / 0.14);
    this.smoothLevel = this.smoothLevel * 0.65 + visualTarget * 0.35;

    return { level: this.smoothLevel, talking };
  }
}
