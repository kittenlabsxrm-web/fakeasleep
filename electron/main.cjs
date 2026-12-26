const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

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

let mainWindow = null;
let worker = null;
let lanBridge = null;

function resolveApiKey(override) {
  const candidate = (override || process.env.SMARTSPECTRA_API_KEY || '').trim();
  if (!candidate || candidate === 'your_api_key_here') return null;
  return candidate;
}

function safeSend(channel, payload) {
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(channel, payload);
    }
  } catch {
    // ignore send after window close
  }
}

async function ensureWorker() {
  if (worker) return worker;
  const modUrl = pathToFileURL(path.resolve(__dirname, 'smartspectraWorker.mjs')).href;
  const { SmartSpectraWorker } = await import(modUrl);
  worker = new SmartSpectraWorker({
    onMetrics: (payload) => safeSend('fakeasleep:metrics', payload),
    onStatus: (status) => safeSend('fakeasleep:status', status),
  });
  return worker;
}

async function ensureLanBridge() {
  if (lanBridge) return lanBridge;
  const modUrl = pathToFileURL(path.resolve(__dirname, 'lanServer.mjs')).href;
  const { LanPhoneBridge } = await import(modUrl);
  lanBridge = new LanPhoneBridge({
    onFrame: (pixels, width, height, timestampUs) => {
      worker?.pushRgbaFrame(pixels, width, height, timestampUs);
    },
    onStatus: (status) => safeSend('fakeasleep:lanStatus', status),
  });
  return lanBridge;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 780,
    minWidth: 360,
    minHeight: 540,
    backgroundColor: '#08111f',
    title: 'FakeAsleep | Presage SmartSpectra Edition',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.resolve(__dirname, 'preload.cjs'),
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.resolve(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('fakeasleep:hasEnvApiKey', () => Boolean(resolveApiKey(null)));

ipcMain.handle('fakeasleep:getCameraCount', async () => {
  try {
    const { SmartSpectraSDK } = await import('@smartspectra/node-sdk');
    const cams = SmartSpectraSDK.availableCameras();
    return Array.isArray(cams) ? cams.length : 0;
  } catch {
    return 0;
  }
});

ipcMain.handle('fakeasleep:startLocalSdk', async (_event, options) => {
  try {
    const apiKey = resolveApiKey(options?.apiKey);
    if (!apiKey) {
      return { ok: false, error: 'Missing SMARTSPECTRA_API_KEY in .env or modal input.' };
    }
    if (lanBridge) await lanBridge.stop();
    const w = await ensureWorker();
    await w.start({ apiKey, mode: 'smartspectra-local', deviceIndex: options?.deviceIndex });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
});

ipcMain.handle('fakeasleep:stopSdk', async () => {
  if (lanBridge) await lanBridge.stop();
  if (worker) await worker.stop();
});

ipcMain.handle('fakeasleep:startLanBridge', async (_event, options) => {
  try {
    const apiKey = resolveApiKey(options?.apiKey);
    if (!apiKey) {
      return {
        running: false,
        url: null,
        qrDataUrl: null,
        phoneConnected: false,
        fps: 0,
        error: 'Missing SMARTSPECTRA_API_KEY in .env or modal input.',
      };
    }
    const w = await ensureWorker();
    await w.start({ apiKey, mode: 'smartspectra-lan' });
    const bridge = await ensureLanBridge();
    return await bridge.start(8443);
  } catch (err) {
    return {
      running: false,
      url: null,
      qrDataUrl: null,
      phoneConnected: false,
      fps: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
});

ipcMain.handle('fakeasleep:stopLanBridge', async () => {
  if (lanBridge) await lanBridge.stop();
  if (worker) await worker.stop();
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

let isQuitting = false;
app.on('before-quit', (event) => {
  if (isQuitting) return;
  if (worker?.isRunning() || lanBridge?.getStatus?.().running) {
    event.preventDefault();
    isQuitting = true;
    const timeout = setTimeout(() => app.exit(0), 4000);
    Promise.allSettled([lanBridge?.stop(), worker?.stop()]).finally(() => {
      clearTimeout(timeout);
      app.exit(0);
    });
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
