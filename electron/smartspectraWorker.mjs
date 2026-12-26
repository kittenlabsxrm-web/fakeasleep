import {
  SmartSpectraSDK,
  CameraSelection,
  MetricType,
  PixelFormat,
  ProcessingStatus,
  ValidationCode,
} from '@smartspectra/node-sdk';
import { decodeMetrics } from '@smartspectra/node-sdk/messages';

const LEFT_EYE_IDX = [33, 160, 158, 133, 153, 144];
const RIGHT_EYE_IDX = [362, 385, 387, 263, 373, 380];

function dist2D(a, b) {
  return Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0));
}

function earFor(pts) {
  if (!pts || pts.length < 6) return null;
  const h = dist2D(pts[0], pts[3]);
  if (h <= 1e-6) return null;
  return (dist2D(pts[1], pts[5]) + dist2D(pts[2], pts[4])) / (2 * h);
}

function computeMeanEAR(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 388) return null;
  const l = earFor(LEFT_EYE_IDX.map((i) => landmarks[i]));
  const r = earFor(RIGHT_EYE_IDX.map((i) => landmarks[i]));
  if (l === null && r === null) return null;
  if (l === null) return r;
  if (r === null) return l;
  return (l + r) / 2;
}

const VALIDATION_HINTS = {
  [ValidationCode.kOk]: 'Signal OK',
  [ValidationCode.kNoFaceFound]: 'No face found. Step into view.',
  [ValidationCode.kMultipleFacesFound]: 'Multiple faces detected. Keep one player in view.',
  [ValidationCode.kFaceNotCentered]: 'Center your face and upper chest in the frame.',
  [ValidationCode.kTooDark]: 'Too dark. Turn on a soft front light.',
  [ValidationCode.kTooBright]: 'Too bright. Reduce glare behind you.',
  [ValidationCode.kChestNotVisible]: 'Tilt webcam slightly down or lean back so upper chest shows.',
  [ValidationCode.kCameraTuning]: 'Camera adjusting exposure...',
  [ValidationCode.kFrameRateTooLow]: 'Frame rate too low for steady sensing.',
  [ValidationCode.kExcessiveMotion]: 'Hold slightly steadier for a clean read.',
  [ValidationCode.kFaceTooClose]: 'Move slightly farther from the camera.',
  [ValidationCode.kFaceTooFar]: 'Move slightly closer to the camera.',
  [ValidationCode.kFaceTooHigh]: 'Face is too high in the frame.',
  [ValidationCode.kFaceTooLow]: 'Face is too low in the frame.',
  [ValidationCode.kFaceNotForward]: 'Face forward toward the camera.',
};

function latestEntry(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list[list.length - 1];
}

export class SmartSpectraWorker {
  constructor({ onMetrics, onStatus }) {
    this.onMetrics = onMetrics;
    this.onStatus = onStatus;
    this.sdk = null;
    this.mode = null;
    this.lastQualityOk = false;
    this.lastQualityHint = 'Waiting for camera signal...';
    this.lastTimestampUs = 0;
    this.lastValidationEmitMs = 0;
    this.lastValidationCode = -1;
    this.lastEar = null;
    this.lastDiagLogMs = 0;
    this.hasStartedRunning = false;
    this.loggedFirstMetrics = false;
    this.cached = this.createEmptyCache();
  }

  createEmptyCache() {
    return {
      eyesClosed: false,
      eyeOpenness: 0.9,
      blinking: false,
      talking: false,
      breathingTrace: null,
      breathingRateBpm: null,
      pulseBpm: null,
      faceStable: true,
    };
  }

  isRunning() {
    return this.sdk !== null;
  }

  getMode() {
    return this.mode;
  }

  async start({ apiKey, mode, deviceIndex }) {
    await this.stop();
    if (!apiKey || apiKey === 'your_api_key_here') {
      throw new Error('Missing SMARTSPECTRA_API_KEY. Set it in .env or paste it in the consent modal.');
    }

    // Prevent Media Foundation 0xC00D3704 crash when no physical desktop webcam is attached
    if (mode === 'smartspectra-local') {
      let cams = [];
      try {
        cams = SmartSpectraSDK.availableCameras();
      } catch {
        cams = [];
      }
      if (!Array.isArray(cams) || cams.length === 0) {
        throw new Error('No desktop webcam detected on this PC. Use Phone via Wi-Fi QR instead.');
      }
    }

    this.mode = mode;
    this.lastQualityOk = false;
    this.lastQualityHint = 'Warming up SmartSpectra...';
    this.lastTimestampUs = 0;
    this.lastValidationEmitMs = 0;
    this.lastValidationCode = -1;
    this.lastEar = null;
    this.lastDiagLogMs = 0;
    this.hasStartedRunning = false;
    this.loggedFirstMetrics = false;
    this.cached = this.createEmptyCache();

    const sdk = new SmartSpectraSDK({
      apiKey,
      enableTelemetry: false,
      requestedMetrics: [
        MetricType.CHEST_BREATHING,
        MetricType.BREATHING_RATE,
        MetricType.PULSE_RATE,
        MetricType.FACE_LANDMARKS,
        MetricType.BLINKING,
        MetricType.TALKING,
      ],
    });

    const safeStatus = (payload) => {
      try {
        this.onStatus?.(payload);
      } catch {
        // Never allow JS exceptions to escape into koffi native callbacks
      }
    };

    sdk.on('validationStatus', (code, _tsUs, hint) => {
      try {
        this.lastQualityOk = code === ValidationCode.kOk;
        this.lastQualityHint =
          code === ValidationCode.kChestNotVisible
            ? VALIDATION_HINTS[ValidationCode.kChestNotVisible]
            : hint || VALIDATION_HINTS[code] || 'Adjust face and lighting';
        if (code !== this.lastValidationCode) {
          this.lastValidationCode = code;
          console.log('[SDK] val:', code, this.lastQualityHint);
        }
        safeStatus({
          running: true,
          mode: this.mode,
          qualityOk: this.lastQualityOk,
          hint: this.lastQualityHint,
        });
        const nowMs = Date.now();
        if (nowMs - this.lastValidationEmitMs >= 250) {
          this.lastValidationEmitMs = nowMs;
          this.onMetrics?.({
            timestampMs: nowMs,
            source: this.mode || 'smartspectra-local',
            qualityOk: this.lastQualityOk,
            qualityHint: this.lastQualityHint,
            ...this.cached,
            breathingTraceBatch: null,
          });
        }
      } catch {
        // swallow native callback boundary error
      }
    });

    sdk.on('error', (code, message) => {
      try {
        safeStatus({
          running: false,
          mode: this.mode,
          qualityOk: false,
          hint: message || `SDK error ${code}`,
          error: message || `SDK error code ${code}`,
        });
      } catch {
        // swallow native callback boundary error
      }
    });

    sdk.on('processingStatus', (status) => {
      try {
        if (
          status === ProcessingStatus.kStarting ||
          status === ProcessingStatus.kRunning
        ) {
          this.hasStartedRunning = true;
          safeStatus({
            running: true,
            mode: this.mode,
            qualityOk: this.lastQualityOk,
            hint: this.lastQualityHint,
          });
          return;
        }
        // Ignore the initial pre-start kIdle transition emitted before kStarting
        if (status === ProcessingStatus.kIdle && !this.hasStartedRunning) {
          return;
        }
        safeStatus({
          running: false,
          mode: this.mode,
          qualityOk: this.lastQualityOk,
          hint: this.lastQualityHint,
        });
      } catch {
        // swallow native callback boundary error
      }
    });

    sdk.on('metrics', (buf) => {
      try {
        const metrics = decodeMetrics(buf);
        const nowMs = Date.now();

        const upperList = Array.isArray(metrics.breathing?.upperTrace)
          ? metrics.breathing.upperTrace
          : [];
        const breathingTraceBatch = upperList
          .map((item) => item?.value)
          .filter((v) => typeof v === 'number' && Number.isFinite(v));
        const upperEntry = latestEntry(upperList);
        const rateEntry = latestEntry(metrics.breathing?.rate);
        const pulseEntry = latestEntry(metrics.cardio?.pulseRate);
        const landmarksEntry = latestEntry(metrics.face?.landmarks);
        const blinkEntry = latestEntry(metrics.face?.blinking);
        const talkEntry = latestEntry(metrics.face?.talking);

        const lmCount = landmarksEntry?.value?.length ?? 0;
        let earVal = null;
        if (landmarksEntry?.value && lmCount >= 388) {
          const ear = computeMeanEAR(landmarksEntry.value);
          if (ear !== null) {
            earVal = ear;
            this.lastEar = ear;
            this.cached.eyeOpenness = Math.max(0, Math.min(1, (ear - 0.1) / 0.22));
            this.cached.eyesClosed = ear < 0.215 || Boolean(blinkEntry?.detected);
          }
          if (typeof landmarksEntry.stable === 'boolean') {
            this.cached.faceStable = landmarksEntry.stable;
          }
        } else if (blinkEntry && typeof blinkEntry.detected === 'boolean') {
          this.cached.eyesClosed = blinkEntry.detected;
        }
        if (blinkEntry && typeof blinkEntry.detected === 'boolean') {
          this.cached.blinking = blinkEntry.detected;
        }
        if (talkEntry && typeof talkEntry.detected === 'boolean') {
          this.cached.talking = talkEntry.detected;
        }
        if (typeof upperEntry?.value === 'number' && Number.isFinite(upperEntry.value)) {
          this.cached.breathingTrace = upperEntry.value;
        }
        if (typeof rateEntry?.value === 'number' && Number.isFinite(rateEntry.value)) {
          this.cached.breathingRateBpm = rateEntry.value;
        }
        if (typeof pulseEntry?.value === 'number' && Number.isFinite(pulseEntry.value)) {
          this.cached.pulseBpm = pulseEntry.value;
        }

        const hasFullData =
          lmCount >= 388 &&
          (breathingTraceBatch.length > 0 || typeof pulseEntry?.value === 'number');
        const qualityOk = this.lastQualityOk || hasFullData;

        if (!this.loggedFirstMetrics || nowMs - this.lastDiagLogMs >= 2500) {
          this.loggedFirstMetrics = true;
          this.lastDiagLogMs = nowMs;
          console.log(
            `[SDK] val=${this.lastValidationCode} upper=${breathingTraceBatch.length} rate=${this.cached.breathingRateBpm ?? '-'} pulse=${this.cached.pulseBpm ?? '-'} lm=${lmCount} ear=${earVal !== null ? earVal.toFixed(3) : this.lastEar !== null ? this.lastEar.toFixed(3) : '-'} blink=${this.cached.blinking} talk=${this.cached.talking} eyesClosed=${this.cached.eyesClosed}`
          );
        }

        this.onMetrics?.({
          timestampMs: nowMs,
          source: this.mode || 'smartspectra-local',
          qualityOk,
          qualityHint: this.lastQualityHint,
          ...this.cached,
          breathingTraceBatch: breathingTraceBatch.length > 0 ? breathingTraceBatch : null,
        });
      } catch (err) {
        safeStatus({
          running: true,
          mode: this.mode,
          qualityOk: false,
          hint: err instanceof Error ? err.message : 'Metrics decode warning',
        });
      }
    });

    if (mode === 'smartspectra-lan') {
      sdk.useCustomInput();
    } else if (typeof deviceIndex === 'number') {
      const cams = SmartSpectraSDK.availableCameras();
      const target = cams[deviceIndex];
      sdk.useCamera(target ? CameraSelection.byId(target.id) : CameraSelection.default);
    } else {
      sdk.useCamera(CameraSelection.default);
    }

    sdk.start();
    this.sdk = sdk;
    this.onStatus?.({
      running: true,
      mode: this.mode,
      qualityOk: false,
      hint: 'SmartSpectra started. Waiting for first stable frame...',
    });
  }

  pushRgbaFrame(buffer, width, height, timestampUs) {
    if (!this.sdk || this.mode !== 'smartspectra-lan') return false;
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 64 ||
      width > 1920 ||
      height < 64 ||
      height > 1080
    ) {
      return false;
    }
    const expected = width * height * 4;
    if (!buffer || buffer.length !== expected) return false;
    // Validate and enforce strictly monotonic microsecond timestamps required by sendFrame()
    let ts =
      typeof timestampUs === 'number' && Number.isFinite(timestampUs) && timestampUs > 0
        ? Math.round(timestampUs)
        : Math.round(performance.now() * 1000);
    if (ts <= this.lastTimestampUs) {
      ts = this.lastTimestampUs + 1000;
    }
    this.lastTimestampUs = ts;
    return this.sdk.sendFrame(buffer, width, height, width * 4, PixelFormat.kRGBA, ts);
  }

  async stop() {
    const sdk = this.sdk;
    this.sdk = null;
    this.mode = null;
    this.lastQualityOk = false;
    if (sdk) {
      try {
        await sdk.stopAsync();
      } catch {
        // ignore stop race
      }
      // Allow any in-flight native error/status callbacks to drain before destroy()
      await new Promise((resolve) => setTimeout(resolve, 150));
      try {
        await sdk.destroy();
      } catch {
        // ignore destroy race
      }
    }
    try {
      this.onStatus?.({
        running: false,
        mode: null,
        qualityOk: false,
        hint: 'Camera stopped.',
      });
    } catch {
      // ignore status callback race
    }
  }
}
