import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import https from 'node:https';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import selfsigned from 'selfsigned';
import QRCode from 'qrcode';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PHONE_HTML_PATH = path.resolve(__dirname, '..', 'public', 'phone-cam.html');

function getLanIpAddress() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

/**
 * Local HTTPS + WebSocket phone camera bridge.
 * Generates an in-memory self-signed certificate (never saved to disk)
 * so mobile browsers on the same Wi-Fi allow getUserMedia() and stream
 * frames strictly across the local LAN into @smartspectra/node-sdk.
 */
export class LanPhoneBridge {
  constructor({ onFrame, onStatus }) {
    this.onFrame = onFrame;
    this.onStatus = onStatus;
    this.server = null;
    this.wss = null;
    this.url = null;
    this.qrDataUrl = null;
    this.activeSocket = null;
    this.phoneConnected = false;
    this.fps = 0;
    this.frameCountWindow = 0;
    this.fpsTimer = null;
  }

  getStatus() {
    return {
      running: this.server !== null,
      url: this.url,
      qrDataUrl: this.qrDataUrl,
      phoneConnected: this.phoneConnected,
      fps: this.fps,
      error: null,
    };
  }

  emitStatus(extra = {}) {
    this.onStatus?.({ ...this.getStatus(), ...extra });
  }

  async start(port = 8443) {
    await this.stop();

    const ip = getLanIpAddress();
    const pems = await selfsigned.generate(
      [{ name: 'commonName', value: ip }],
      {
        days: 2,
        keySize: 2048,
        extensions: [
          {
            name: 'subjectAltName',
            altNames: [
              { type: 7, ip },
              { type: 7, ip: '127.0.0.1' },
              { type: 2, value: 'localhost' },
            ],
          },
        ],
      }
    );

    const html = fs.readFileSync(PHONE_HTML_PATH, 'utf8');

    const server = https.createServer({ key: pems.private, cert: pems.cert }, (req, res) => {
      if (req.url === '/' || req.url === '/phone-cam.html' || req.url?.startsWith('/?')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(html);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    });

    const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4 * 1024 * 1024 });

    wss.on('connection', (ws) => {
      if (this.activeSocket && this.activeSocket !== ws) {
        const prev = this.activeSocket;
        try {
          prev.close(1000, 'Replaced by new phone');
        } catch {
          // ignore close race
        }
      }
      this.activeSocket = ws;
      this.phoneConnected = true;
      this.frameCountWindow = 0;
      this.fps = 0;
      this.emitStatus();

      ws.on('message', (raw, isBinary) => {
        if (!isBinary || ws !== this.activeSocket) return;
        const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
        // Binary header: uint16 width, uint16 height, float64 timestampUs (12 bytes total)
        if (buf.length <= 12) return;
        const width = buf.readUInt16LE(0);
        const height = buf.readUInt16LE(2);
        const timestampUs = buf.readDoubleLE(4);
        if (
          width < 64 ||
          width > 1280 ||
          height < 64 ||
          height > 1280 ||
          !Number.isFinite(timestampUs)
        ) {
          return;
        }
        const pixels = buf.subarray(12);
        if (pixels.length !== width * height * 4) return;
        this.frameCountWindow += 1;
        this.onFrame?.(pixels, width, height, timestampUs);
      });

      ws.on('close', () => {
        if (ws !== this.activeSocket) return;
        this.activeSocket = null;
        this.phoneConnected = false;
        this.fps = 0;
        this.emitStatus();
      });
    });

    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '0.0.0.0', () => resolve());
    });

    this.server = server;
    this.wss = wss;
    this.url = `https://${ip}:${port}/`;
    this.qrDataUrl = await QRCode.toDataURL(this.url, { width: 220, margin: 1 });

    this.fpsTimer = setInterval(() => {
      this.fps = this.frameCountWindow;
      this.frameCountWindow = 0;
      if (this.phoneConnected) {
        this.emitStatus();
      }
    }, 1000);

    const status = this.getStatus();
    this.emitStatus();
    return status;
  }

  async stop() {
    if (this.fpsTimer) {
      clearInterval(this.fpsTimer);
      this.fpsTimer = null;
    }
    this.activeSocket = null;
    this.phoneConnected = false;
    this.fps = 0;
    this.url = null;
    this.qrDataUrl = null;
    if (this.wss) {
      for (const client of this.wss.clients) {
        try {
          client.close();
        } catch {
          // ignore
        }
      }
      this.wss.close();
      this.wss = null;
    }
    if (this.server) {
      await new Promise((resolve) => this.server.close(() => resolve()));
      this.server = null;
    }
  }
}

// Optional standalone launch for testing: node electron/lanServer.mjs
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const bridge = new LanPhoneBridge({
    onFrame: () => {},
    onStatus: (s) => console.log('[LAN Bridge]', s.url, 'phone=', s.phoneConnected, 'fps=', s.fps),
  });
  bridge.start(8443).then((s) => {
    console.log('Open on phone (same Wi-Fi):', s.url);
  });
}
