import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { computeMeanEARFromLandmarks } from './signalEngine.ts';
import type { RawNormalizedPayload } from './types.ts';

export type BrowserCameraErrorCode = 'NO_CAMERA' | 'PERMISSION_DENIED' | 'INIT_FAILED';

export interface BrowserCameraStartResult {
  ok: boolean;
  errorCode?: BrowserCameraErrorCode;
  message?: string;
}

const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const FACE_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task';

/**
 * On-device Browser Camera preview sensing (MediaPipe FaceLandmarker + chest motion oscillation).
 * Runs 100% locally in the browser with zero video upload.
 * Clearly badged as "Browser Camera (On-Device)" - distinct from the native Electron @smartspectra/node-sdk build.
 */
export class BrowserCameraEngine {
  private stream: MediaStream | null = null;
  private landmarker: FaceLandmarker | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private chestCanvas: HTMLCanvasElement;
  private chestCtx: CanvasRenderingContext2D | null;
  private prevChestLuma: Float32Array | null = null;
  private smoothChestTrace = 0;
  private rafId: number | null = null;
  private lastVideoTime = -1;
  private consecutiveErrors = 0;
  private running = false;
  private onMetrics: (payload: RawNormalizedPayload) => void;
  private onStatus: (hint: string, ok: boolean) => void;

  constructor(options: {
    onMetrics: (payload: RawNormalizedPayload) => void;
    onStatus: (hint: string, ok: boolean) => void;
  }) {
    this.onMetrics = options.onMetrics;
    this.onStatus = options.onStatus;
    this.chestCanvas = document.createElement('canvas');
    this.chestCanvas.width = 48;
    this.chestCanvas.height = 36;
    this.chestCtx = this.chestCanvas.getContext('2d', { willReadFrequently: true });
  }

  public isRunning(): boolean {
    return this.running;
  }

  public getStream(): MediaStream | null {
    return this.stream;
  }

  public async start(videoEl: HTMLVideoElement): Promise<BrowserCameraStartResult> {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) {
      return {
        ok: false,
        errorCode: 'NO_CAMERA',
        message: 'This browser does not expose camera access. Use HTTPS or touch controls.',
      };
    }

    this.onStatus('Requesting camera permission...', false);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, min: 15 },
        },
        audio: false,
      });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return {
          ok: false,
          errorCode: 'NO_CAMERA',
          message: 'No webcam detected on this device.',
        };
      }
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        return {
          ok: false,
          errorCode: 'PERMISSION_DENIED',
          message: 'Camera permission was denied. Allow camera access in browser settings.',
        };
      }
      return {
        ok: false,
        errorCode: 'INIT_FAILED',
        message: err instanceof Error ? err.message : 'Unable to open camera.',
      };
    }

    this.videoEl = videoEl;
    videoEl.srcObject = this.stream;
    videoEl.muted = true;
    videoEl.playsInline = true;
    await videoEl.play().catch(() => {});

    this.onStatus('Loading on-device face model...', false);
    try {
      if (!this.landmarker) {
        const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
        try {
          this.landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: FACE_LANDMARKER_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numFaces: 1,
            outputFaceBlendshapes: true,
          });
        } catch {
          // Graceful CPU fallback on older mobile GPUs / restricted WebGL
          this.landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: FACE_LANDMARKER_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numFaces: 1,
            outputFaceBlendshapes: true,
          });
        }
      }
    } catch (err) {
      this.stop();
      return {
        ok: false,
        errorCode: 'INIT_FAILED',
        message:
          err instanceof Error
            ? `Face model failed to load: ${err.message}`
            : 'Face model failed to load.',
      };
    }

    this.running = true;
    this.lastVideoTime = -1;
    this.consecutiveErrors = 0;
    this.prevChestLuma = null;
    this.smoothChestTrace = 0;
    this.onStatus('Browser camera LIVE (on-device)', true);
    this.pumpFrame();
    return { ok: true };
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
      this.videoEl = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.prevChestLuma = null;
  }

  private pumpFrame = (): void => {
    if (!this.running || !this.videoEl || !this.landmarker) return;
    const video = this.videoEl;
    if (video.readyState >= 2 && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      const nowMs = performance.now();
      try {
        const res = this.landmarker.detectForVideo(video, nowMs);

        const landmarks = res.faceLandmarks?.[0];
        if (!landmarks || landmarks.length < 388) {
          this.onMetrics({
            timestampMs: nowMs,
            source: 'browser-camera',
            qualityOk: false,
            qualityHint: 'Center your face and shoulders in the frame',
            eyesClosed: false,
            eyeOpenness: 0.9,
            blinking: false,
            talking: false,
            breathingTrace: null,
            breathingRateBpm: null,
            pulseBpm: null,
          });
        } else {
          // Prefer blendshapes for crisp eye closure & sensitive giggle/whisper detection
          let blinkL = 0;
          let blinkR = 0;
          let jawOpen = 0;
          let mouthStretchL = 0;
          let mouthStretchR = 0;
          const shapes = res.faceBlendshapes?.[0]?.categories;
          if (shapes && shapes.length > 0) {
            for (const cat of shapes) {
              if (cat.categoryName === 'eyeBlinkLeft') blinkL = cat.score;
              else if (cat.categoryName === 'eyeBlinkRight') blinkR = cat.score;
              else if (cat.categoryName === 'jawOpen') jawOpen = cat.score;
              else if (cat.categoryName === 'mouthStretchLeft') mouthStretchL = cat.score;
              else if (cat.categoryName === 'mouthStretchRight') mouthStretchR = cat.score;
            }
          }

          let eyesClosed = false;
          let eyeOpenness = 0.9;
          if (shapes && shapes.length > 0) {
            const avgBlink = (blinkL + blinkR) / 2;
            eyesClosed = avgBlink > 0.52;
            eyeOpenness = Math.max(0, Math.min(1, 1 - avgBlink));
          } else {
            const ear = computeMeanEARFromLandmarks(landmarks);
            if (ear !== null) {
              eyesClosed = ear < 0.19;
              eyeOpenness = Math.max(0, Math.min(1, (ear - 0.1) / 0.22));
            }
          }

          // Sensitive visual talking/giggle cue (pairs nicely with optional on-device Mic detector)
          const talking = jawOpen > 0.13 || mouthStretchL + mouthStretchR > 0.45;
          const chestTrace = this.estimateChestMotion(video, landmarks[152]?.y ?? 0.65);

          this.onMetrics({
            timestampMs: nowMs,
            source: 'browser-camera',
            qualityOk: true,
            qualityHint: 'Browser Camera LIVE (on-device)',
            eyesClosed,
            eyeOpenness,
            blinking: eyesClosed,
            talking,
            breathingTrace: chestTrace,
            breathingRateBpm: null,
            pulseBpm: null, // Browser preview does not claim rPPG pulse; Presage Electron SDK provides pulse
          });
        }
        this.consecutiveErrors = 0;
      } catch {
        this.consecutiveErrors += 1;
        this.onMetrics({
          timestampMs: nowMs,
          source: 'browser-camera',
          qualityOk: false,
          qualityHint: 'Camera frame skipped. Adjusting...',
          eyesClosed: false,
          eyeOpenness: 0.9,
          blinking: false,
          talking: false,
          breathingTrace: null,
          breathingRateBpm: null,
          pulseBpm: null,
        });
        if (this.consecutiveErrors >= 15) {
          this.stop();
          this.onStatus('Camera paused after repeated frame errors. Tap Camera to retry.', false);
          return;
        }
      }
    }
    this.rafId = requestAnimationFrame(this.pumpFrame);
  };

  /**
   * Lightweight vertical chest/shoulder motion estimate from the region below the chin.
   * Produces a smooth relative oscillation fed into the anti-flatline breathing tracker.
   */
  private estimateChestMotion(video: HTMLVideoElement, chinNormY: number): number {
    if (!this.chestCtx || video.videoWidth === 0 || video.videoHeight === 0) return 0;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const sy = Math.min(vh * 0.78, Math.max(0, (chinNormY + 0.04) * vh));
    const sh = Math.max(24, vh - sy);
    const sx = vw * 0.2;
    const sw = vw * 0.6;

    const cw = this.chestCanvas.width;
    const ch = this.chestCanvas.height;
    this.chestCtx.drawImage(video, sx, sy, sw, sh, 0, 0, cw, ch);
    const data = this.chestCtx.getImageData(0, 0, cw, ch).data;

    const count = cw * ch;
    const luma = new Float32Array(count);
    let weightedDiffY = 0;
    let totalDiff = 0;

    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const idx = y * cw + x;
        const p = idx * 4;
        const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
        luma[idx] = lum;
        if (this.prevChestLuma) {
          const diff = lum - this.prevChestLuma[idx];
          weightedDiffY += diff * (y / ch - 0.5);
          totalDiff += diff;
        }
      }
    }

    this.prevChestLuma = luma;
    const rawSignal = (weightedDiffY / count) * 0.6 + (totalDiff / count) * 0.035;
    this.smoothChestTrace = this.smoothChestTrace * 0.82 + Math.max(-1.2, Math.min(1.2, rawSignal)) * 0.45;
    return this.smoothChestTrace;
  }
}
