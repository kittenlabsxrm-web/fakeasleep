import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import {
  SmartSpectraSDK,
  MetricType,
  PixelFormat,
  ValidationCode,
  breathingMetrics,
  cardioMetrics,
  faceMetrics,
} from '@smartspectra/node-sdk';
import { decodeMetrics, Metrics } from '@smartspectra/node-sdk/messages';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadLocalEnv() {
  const envPath = path.resolve(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadLocalEnv();

console.log('Node version:', process.version);
console.log('Platform/Arch:', `${process.platform}-${process.arch}`);
console.log('SmartSpectraSDK.version:', SmartSpectraSDK.version);
console.log('Exported bundles:', {
  breathingMetrics,
  cardioMetrics,
  faceMetrics,
});
console.log('Required MetricTypes:', {
  CHEST_BREATHING: MetricType.CHEST_BREATHING,
  BREATHING_RATE: MetricType.BREATHING_RATE,
  FACE_LANDMARKS: MetricType.FACE_LANDMARKS,
  BLINKING: MetricType.BLINKING,
  TALKING: MetricType.TALKING,
  EXPRESSIONS: MetricType.EXPRESSIONS,
  PULSE_RATE: MetricType.PULSE_RATE,
});
console.log('PixelFormat.kRGBA:', PixelFormat.kRGBA, 'PixelFormat.kRGB:', PixelFormat.kRGB);
console.log('ValidationCode.kOk:', ValidationCode.kOk);
console.log('Metrics decoder ready:', typeof decodeMetrics === 'function', typeof Metrics?.decode === 'function');

try {
  const cameras = SmartSpectraSDK.availableCameras();
  console.log('Detected cameras via SDK:', cameras.length, cameras);
} catch (err) {
  console.log('Camera discovery note:', err instanceof Error ? err.message : String(err));
}

try {
  const mainEntry = require('@smartspectra/node-sdk/main');
  console.log('Main entry bindSmartSpectraIpc:', typeof mainEntry.bindSmartSpectraIpc);
} catch (err) {
  console.log('Main entry check note:', err instanceof Error ? err.message : String(err));
}

const apiKey = (process.env.SMARTSPECTRA_API_KEY || '').trim();
if (apiKey && apiKey !== 'your_api_key_here') {
  const sdk = new SmartSpectraSDK({
    apiKey,
    enableTelemetry: false,
    requestedMetrics: [...breathingMetrics, ...faceMetrics, MetricType.PULSE_RATE],
  });
  console.log('SDK instance constructed with local .env key (status:', sdk.processingStatus, ')');
  try {
    const readiness = await sdk.checkDeviceReadiness();
    console.log('Device readiness verdict:', readiness.verdict);
    console.log('Device readiness reason:', readiness.reason);
  } catch (err) {
    console.log('Device readiness check error:', err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  } finally {
    await sdk.destroy();
    console.log('SDK instance cleanly destroyed.');
  }
} else {
  console.log('No SMARTSPECTRA_API_KEY in env or .env (instantiation skipped; native library loaded cleanly).');
}
