# FakeAsleep

**Pretend to sleep on Christmas Eve until Santa drops the big gift.**

[Play Live (Mobile & Desktop)](https://fakeasleep.netlify.app) · [Watch 54s Demo Video](https://youtu.be/YwP-Xb6X6WE) · [DEV.to Submission](https://dev.to/kittenlabs/fakeasleep-pretend-to-sleep-on-christmas-eve-until-santa-drops-the-big-gift-he4)

Built for the **DEV.to Presage SmartSpectra SDK Challenge: Round Two** (`#presagechallenge`) by **Yefan Tao** (`@kittenlabs`).

| Live `@smartspectra/node-sdk` Gameplay | Victory Unwrap & Gift Shelf |
| :---: | :---: |
| ![FakeAsleep live SmartSpectra gameplay](docs/screenshot-gameplay.jpg) | ![FakeAsleep victory unwrap celebration](docs/screenshot-victory.jpg) |

Everybody remembers pretending to sleep on Christmas Eve: peeking when Santa looks away, snapping your eyes shut the instant bells ring, holding back giggles, and breathing way too slowly on purpose so he leaves the big box under the tree. **FakeAsleep** turns that exact childhood moment into a contactless human-sensing stealth game powered by **`@smartspectra/node-sdk`**, wrapped in a rich animated Christmas Eve diorama with a procedural public-domain Christmas medley (*Jingle Bells*, *We Wish You a Merry Christmas*, and *Silent Night*), a 7-item collectible **Gift Shelf**, and a **Global Holiday Leaderboard**.

> **Non-Medical Notice:** FakeAsleep is a holiday game and interactive experience only. It is not a medical, diagnostic, therapeutic, or clinical tool.

---

## How It Responds to Human Signals

When running in the **Desktop Electron app** with a live camera (direct USB webcam or the built-in local Wi-Fi phone camera bridge), FakeAsleep reads these real-time signals from **`@smartspectra/node-sdk` (`3.5.0`)**:

| Presage SmartSpectra Signal | Protobuf Field | How It Drives FakeAsleep |
| :--- | :--- | :--- |
| **Face Landmarks (478 pts)** | `face.landmarks` | Computes Eye Aspect Ratio (EAR) with a 200ms debounce so quick natural blinks do not fool the game, while deliberate shut eyes drop the cozy eyelid curtain. |
| **Talking Detection** | `face.talking` | Flags midnight giggles and raises Santa's suspicion meter (debounced 80ms). |
| **Chest Breathing Trace** | `breathing.upperTrace` + `breathing.rate` | Drives the fake-sleep **Sleep Trust** meter. Slow, rhythmic deep breaths upgrade your gift (`Socks -> Toy Train -> Giant Golden Box`). **Anti-flatline rule:** a flat or missing trace never counts as calm breathing. |
| **Pulse Rate Estimate** | `cardio.pulseRate` | Purely shapes fireplace warmth and fairy-light glow ambience relative to your stationary session baseline. It never punishes the player. |
| **Validation Status** | `validationStatus` | If lighting is low or your face leaves the frame, the game **pauses suspicion and timer** with a clear hint instead of penalizing you. |

---

## Three Ways to Play

### 1. Live Desktop App with Presage SmartSpectra SDK (Primary Submission)
Requires Node.js >= 20 on Windows x64 (macOS/Linux supported by `@smartspectra/node-sdk`).

```bash
npm install
cp .env.example .env
# Add your own SMARTSPECTRA_API_KEY inside .env (never commit .env!)
npm run verify:sdk
npm test
npm run build
npm start
```

Click **`Play With Camera`** (or **`Camera: OFF`**) to review the Consent modal, then pick:
- **Use Desktop Webcam:** uses your local USB/built-in webcam via `useCamera()`.
- **Use Phone via Wi-Fi QR:** no webcam on your PC? Scan the QR code with your phone on the same Wi-Fi. An in-memory self-signed HTTPS + WebSocket bridge (`electron/lanServer.mjs`) streams aspect-ratio-preserving frames strictly across your local network into `sdk.sendFrame()`, with zero cloud video relay and no face video shown inside the game window.

### 2. Hosted Web Preview: Browser Camera Mode (On-Device)
Live URL: https://fakeasleep.netlify.app

Because Presage SmartSpectra is a native Node.js/Electron SDK (no browser-only runtime), the hosted web preview transparently offers an optional **Browser Camera (On-Device)** mode powered by `@mediapipe/tasks-vision` FaceLandmarker plus chest-motion oscillation so judges and players on phones or laptops can play hands-free instantly with hidden on-device video processing (no face preview is displayed on screen). If no webcam is found on a desktop PC, it shows a scannable QR code to open the game right on your phone. This mode is clearly badged **`Browser Camera`** and is distinct from the Electron Presage SDK build.

### 3. Touch, Keyboard & Sample Replay
Play immediately with ergonomic mobile thumb pads (`HOLD: SHUT EYES`, `FAKE BREATH`), desktop keyboard (`Hold Space` to shut eyes, hold and release `B` or `Shift` slowly to fake deep breaths, `M` to mute Christmas BGM), or watch **`Sample Signals`**.

---

## Consent and Data Handling

- **Camera starts OFF:** no camera is accessed until you explicitly confirm inside the consent dialog.
- **SDK telemetry disabled:** `SmartSpectraSDK` is initialized with `enableTelemetry: false`.
- **No recording or disk storage:** FakeAsleep does not record video, save camera frames, or export biometric logs. Active waveform buffers live in memory only and reset when you stop capture or close the app.
- **Always-visible stop control:** click **`Camera: LIVE`** anytime to stop immediately.
- **Hidden camera processing:** in-game sensing uses an offscreen video element so no human face feed is displayed on screen.
- **Local LAN bridge:** runs only on your local Wi-Fi using an ephemeral in-memory self-signed TLS certificate (never written to disk).
- **Leaderboard privacy:** public scores store only sanitized nickname, score, gift tier, mode label, and timestamp. Zero camera or biometric data is ever sent.
- **Non-medical scope:** pulse and breathing values are used solely for entertainment and gameplay feedback.

## License

MIT License. Copyright (c) 2026 Yefan Tao.
