import './styles.css';
import QRCode from 'qrcode';
import { CozyAudioEngine } from './game/audio.ts';
import { BrowserCameraEngine } from './game/browserCamera.ts';
import {
  ALL_COLLECTIBLES,
  getUnlockedGiftIds,
  pickGiftForTier,
  recordUnlockedGift,
  renderGiftSvg,
  type CollectibleGift,
} from './game/gifts.ts';
import {
  fetchLeaderboard,
  getSavedPlayerName,
  submitScore,
  type LeaderboardResult,
} from './game/leaderboard.ts';
import { MicGiggleDetector } from './game/micDetector.ts';
import { StorybookRenderer } from './game/renderer.ts';
import { FakeAsleepEngine, LiveSignalNormalizer } from './game/signalEngine.ts';
import {
  GIFT_TIERS,
  type GameSnapshot,
  type GiftTier,
  type LanStatus,
  type SignalSample,
  type SignalSourceMode,
} from './game/types.ts';

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required element #${id}`);
  return el as T;
}

const canvas = getEl<HTMLCanvasElement>('gameCanvas');
const maybeCtx = canvas.getContext('2d');
if (!maybeCtx) throw new Error('Could not acquire 2D canvas context');
const ctx: CanvasRenderingContext2D = maybeCtx;

const waveCanvas = getEl<HTMLCanvasElement>('waveCanvas');
const waveCtx = waveCanvas.getContext('2d');

// UI Elements
const modeBadge = getEl<HTMLElement>('modeBadge');
const cameraBtn = getEl<HTMLButtonElement>('cameraBtn');
const cameraBtnLabel = getEl<HTMLElement>('cameraBtnLabel');
const micBtn = getEl<HTMLButtonElement>('micBtn');
const micBtnLabel = getEl<HTMLElement>('micBtnLabel');
const micLevelBar = getEl<HTMLElement>('micLevelBar');
const muteBtn = getEl<HTMLButtonElement>('muteBtn');
const muteIcon = getEl<HTMLElement>('muteIcon');
const titleOverlay = getEl<HTMLElement>('titleOverlay');
const endOverlay = getEl<HTMLElement>('endOverlay');
const playCameraBtn = getEl<HTMLButtonElement>('playCameraBtn');
const playBtn = getEl<HTMLButtonElement>('playBtn');
const replayBtn = getEl<HTMLButtonElement>('replayBtn');
const openShelfBtn = getEl<HTMLButtonElement>('openShelfBtn');
const openLeaderboardBtn = getEl<HTMLButtonElement>('openLeaderboardBtn');
const playAgainBtn = getEl<HTMLButtonElement>('playAgainBtn');
const endBoardBtn = getEl<HTMLButtonElement>('endBoardBtn');
const backTitleBtn = getEl<HTMLButtonElement>('backTitleBtn');
const idleModeHint = getEl<HTMLElement>('idleModeHint');

const cameraCaptureVideo = getEl<HTMLVideoElement>('cameraCaptureVideo');
const handsFreeTip = getEl<HTMLElement>('handsFreeTip');

const endEyebrow = getEl<HTMLElement>('endEyebrow');
const endTitle = getEl<HTMLElement>('endTitle');
const endCheerBanner = getEl<HTMLElement>('endCheerBanner');
const giftRevealBox = getEl<HTMLElement>('giftRevealBox');
const unwrapGiftBtn = getEl<HTMLButtonElement>('unwrapGiftBtn');
const revealedGiftCard = getEl<HTMLElement>('revealedGiftCard');
const newUnlockPill = getEl<HTMLElement>('newUnlockPill');
const celebrationLayer = getEl<HTMLElement>('celebrationLayer');
const endGiftTag = getEl<HTMLElement>('endGiftTag');
const endGiftSvg = getEl<HTMLElement>('endGiftSvg');
const endGiftName = getEl<HTMLElement>('endGiftName');
const endGiftTagLine = getEl<HTMLElement>('endGiftTagLine');
const endGiftDesc = getEl<HTMLElement>('endGiftDesc');
const endShelfBadge = getEl<HTMLButtonElement>('endShelfBadge');
const endScore = getEl<HTMLElement>('endScore');
const endPeek = getEl<HTMLElement>('endPeek');
const endTrust = getEl<HTMLElement>('endTrust');
const endBest = getEl<HTMLElement>('endBest');
const playerNameInput = getEl<HTMLInputElement>('playerNameInput');
const postScoreBtn = getEl<HTMLButtonElement>('postScoreBtn');
const postScoreStatus = getEl<HTMLElement>('postScoreStatus');

const leaderboardModal = getEl<HTMLElement>('leaderboardModal');
const lbSourceNote = getEl<HTMLElement>('lbSourceNote');
const lbList = getEl<HTMLElement>('lbList');
const closeLeaderboardBtn = getEl<HTMLButtonElement>('closeLeaderboardBtn');

const shelfModal = getEl<HTMLElement>('shelfModal');
const shelfCountNote = getEl<HTMLElement>('shelfCountNote');
const shelfGrid = getEl<HTMLElement>('shelfGrid');
const closeShelfBtn = getEl<HTMLButtonElement>('closeShelfBtn');

const currentScoreInline = getEl<HTMLElement>('currentScoreInline');

const progressPct = getEl<HTMLElement>('progressPct');
const progressBar = getEl<HTMLElement>('progressBar');
const peekPct = getEl<HTMLElement>('peekPct');
const peekBar = getEl<HTMLElement>('peekBar');
const trustPct = getEl<HTMLElement>('trustPct');
const trustBar = getEl<HTMLElement>('trustBar');
const suspicionPct = getEl<HTMLElement>('suspicionPct');
const suspicionBar = getEl<HTMLElement>('suspicionBar');
const currentGiftName = getEl<HTMLElement>('currentGiftName');
const tierDots = Array.from(getEl<HTMLElement>('tierDots').querySelectorAll('.tier-dot'));

const sigEyes = getEl<HTMLElement>('sigEyes');
const sigTalk = getEl<HTMLElement>('sigTalk');
const sigPulse = getEl<HTMLElement>('sigPulse');
const sigBreath = getEl<HTMLElement>('sigBreath');
const qualityPill = getEl<HTMLElement>('qualityPill');
const qualityHint = getEl<HTMLElement>('qualityHint');

const mEyesPill = getEl<HTMLElement>('mEyesPill');
const mBreathPill = getEl<HTMLElement>('mBreathPill');
const mPulsePill = getEl<HTMLElement>('mPulsePill');
const mTrustPill = getEl<HTMLElement>('mTrustPill');

const touchControls = getEl<HTMLElement>('touchControls');
const eyesPad = getEl<HTMLButtonElement>('eyesPad');
const eyesPadSub = getEl<HTMLElement>('eyesPadSub');
const breathPad = getEl<HTMLButtonElement>('breathPad');
const breathPadSub = getEl<HTMLElement>('breathPadSub');
const breathRing = getEl<HTMLElement>('breathRing');

const consentModal = getEl<HTMLElement>('consentModal');
const electronConsentOptions = getEl<HTMLElement>('electronConsentOptions');
const webConsentOptions = getEl<HTMLElement>('webConsentOptions');
const browserCamNotice = getEl<HTMLElement>('browserCamNotice');
const noCameraQrCard = getEl<HTMLElement>('noCameraQrCard');
const phonePlayQrImg = getEl<HTMLImageElement>('phonePlayQrImg');
const startBrowserCamBtn = getEl<HTMLButtonElement>('startBrowserCamBtn');
const envKeyStatus = getEl<HTMLElement>('envKeyStatus');
const apiKeyInput = getEl<HTMLInputElement>('apiKeyInput');
const startLocalCamBtn = getEl<HTMLButtonElement>('startLocalCamBtn');
const startLanCamBtn = getEl<HTMLButtonElement>('startLanCamBtn');
const useReplayBtn = getEl<HTMLButtonElement>('useReplayBtn');
const stayManualBtn = getEl<HTMLButtonElement>('stayManualBtn');
const closeConsentBtn = getEl<HTMLButtonElement>('closeConsentBtn');

const lanModal = getEl<HTMLElement>('lanModal');
const lanQrImg = getEl<HTMLImageElement>('lanQrImg');
const lanUrlText = getEl<HTMLElement>('lanUrlText');
const lanStatusText = getEl<HTMLElement>('lanStatusText');
const lanStartGameBtn = getEl<HTMLButtonElement>('lanStartGameBtn');
const lanStopBtn = getEl<HTMLButtonElement>('lanStopBtn');

// Engines
const audio = new CozyAudioEngine();
const mic = new MicGiggleDetector();
const renderer = new StorybookRenderer();
const normalizer = new LiveSignalNormalizer();

let pendingGift: CollectibleGift | null = null;
let lastRoundScore = 0;
let lastRoundGiftTier = 0;
let lastRoundModeLabel = 'Web';
let latestLiveSignal: SignalSample | null = null;
let latestLiveSignalReceivedAtMs = 0;
let endRoundToken = 0;
let lastDesktopMode: 'smartspectra-local' | 'smartspectra-lan' | null = null;
let activeKeys = { eyes: false, breath: false };
let activePointers = { eyes: new Set<number>(), breath: new Set<number>() };
let lastFrameTime = performance.now();
let lastRenderedState = 'IDLE';

const engine = new FakeAsleepEngine({
  onSantaStateChange: (next) => {
    audio.setGameMood(next);
    if (next === 'SUSPICIOUS') {
      audio.playSleighBellWarning();
    } else if (next === 'INSPECTING') {
      audio.playFloorCreak();
    } else if (next === 'DROPPED_GIFT') {
      audio.playVictory();
    } else if (next === 'CAUGHT') {
      audio.playCaught();
    }
  },
  onGiftTierChange: (tier) => {
    if (tier >= 2) {
      audio.playGiftUpgrade();
    }
  },
  onExhaleReward: () => {
    audio.playExhaleSparkle();
  },
  onHeartbeat: () => {
    audio.playHeartbeatTick();
  },
});

const browserCam = new BrowserCameraEngine({
  onMetrics: (payload) => {
    latestLiveSignal = normalizer.ingest(payload);
    latestLiveSignalReceivedAtMs = performance.now();
  },
  onStatus: (hint, ok) => {
    qualityHint.textContent = hint;
    qualityPill.textContent = ok ? 'Live Cam' : 'Loading';
    qualityPill.classList.toggle('warn', !ok);
  },
});

function stopAllCameras(): void {
  if (browserCam.isRunning()) {
    browserCam.stop();
  }
  if (lastDesktopMode && desktop) {
    void desktop.stopSdk();
    lastDesktopMode = null;
  }
  cameraCaptureVideo.srcObject = null;
  latestLiveSignal = null;
  latestLiveSignalReceivedAtMs = 0;
  normalizer.reset();
  engine.setMode('web-manual');
  updateModeBadge('web-manual');
  updateCameraButton(false);
}

const desktop = window.fakeAsleepDesktop;
if (desktop?.isElectron) {
  electronConsentOptions.classList.remove('hidden');
  webConsentOptions.classList.add('hidden');
  modeBadge.textContent = 'Desktop App';
  playBtn.textContent = 'Keyboard Play';
  stayManualBtn.textContent = 'Keyboard Play';
  idleModeHint.textContent =
    'Desktop mode ready: click Play With Camera to enable live Presage SmartSpectra sensing via webcam or Wi-Fi phone QR bridge.';

  void desktop.hasEnvApiKey().then((hasKey) => {
    envKeyStatus.textContent = hasKey
      ? '(detected in local .env - leave blank to use it)'
      : '(no local .env key detected)';
  });

  if (typeof desktop.getCameraCount === 'function') {
    void desktop.getCameraCount().then((count) => {
      if (count > 0) {
        startLocalCamBtn.disabled = false;
        startLocalCamBtn.textContent = 'Use Desktop Webcam';
        startLocalCamBtn.classList.remove('ghost-btn');
        startLocalCamBtn.classList.add('primary-btn');
        startLanCamBtn.textContent = 'Use Phone via Wi-Fi QR';
        startLanCamBtn.classList.remove('primary-btn');
        startLanCamBtn.classList.add('ghost-btn');
      } else {
        startLocalCamBtn.disabled = true;
        startLocalCamBtn.textContent = 'Desktop Webcam (None Detected)';
        startLocalCamBtn.classList.remove('primary-btn');
        startLocalCamBtn.classList.add('ghost-btn');
        startLanCamBtn.classList.remove('ghost-btn');
        startLanCamBtn.classList.add('primary-btn');
      }
    });
  }

  desktop.onMetrics((payload) => {
    latestLiveSignal = normalizer.ingest(payload);
    latestLiveSignalReceivedAtMs = performance.now();
  });

  desktop.onStatus((status) => {
    if (status.error) {
      qualityHint.textContent = status.error;
      qualityPill.textContent = 'Error';
      qualityPill.classList.add('warn');
    } else if (status.running && status.hint) {
      qualityHint.textContent = status.hint;
      qualityPill.textContent = status.qualityOk ? 'Signal OK' : 'Adjust';
      qualityPill.classList.toggle('warn', !status.qualityOk);
    }
    if (!status.running) {
      latestLiveSignal = null;
      latestLiveSignalReceivedAtMs = 0;
      lastDesktopMode = null;
      updateCameraButton(false);
      const currentMode = engine.getMode();
      if (
        status.error &&
        lastRenderedState === 'IDLE' &&
        (currentMode === 'smartspectra-local' || currentMode === 'smartspectra-lan')
      ) {
        engine.setMode('web-manual');
        updateModeBadge('web-manual');
      }
    } else if (status.mode) {
      lastDesktopMode = status.mode;
      updateCameraButton(true);
    }
  });

  desktop.onLanStatus((status) => {
    renderLanStatus(status);
  });
}

function updateModeBadge(mode: SignalSourceMode): void {
  const labels: Record<SignalSourceMode, string> = {
    'web-manual': 'Web Preview',
    'web-replay': 'Sample Replay',
    'browser-camera': 'Browser Camera',
    'smartspectra-local': 'Live SmartSpectra',
    'smartspectra-lan': 'Live Phone Bridge',
  };
  modeBadge.textContent = labels[mode];
}

function updateCameraButton(isLive: boolean): void {
  cameraBtn.classList.toggle('live', isLive);
  cameraBtnLabel.textContent = isLive ? 'Camera: LIVE' : 'Camera: OFF';
}

function resizeCanvas(): { w: number; h: number; dpr: number } {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) {
    return { w: 0, h: 0, dpr };
  }
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w: rect.width, h: rect.height, dpr };
}

function syncDeviceCopy(): void {
  if (desktop?.isElectron) return;
  const isTouchMobile = window.matchMedia('(max-width: 899px), (pointer: coarse)').matches;
  const manualLabel = isTouchMobile ? 'Touch Play' : 'Keyboard Play';
  playBtn.textContent = manualLabel;
  stayManualBtn.textContent = manualLabel;
  idleModeHint.textContent = isTouchMobile
    ? 'Includes Christmas songs BGM and hidden on-device camera play. Tap Play With Camera or Touch Play to start.'
    : 'Includes Christmas songs BGM and hidden on-device camera play. Play with your webcam or Space / B keys. Run the Electron app for Presage SmartSpectra SDK.';
  if (!browserCam.isRunning() && !lastDesktopMode) {
    qualityHint.textContent = isTouchMobile
      ? 'Hold the thumb pads below to shut eyes and fake slow sleep breaths.'
      : 'Hold Space to shut eyes. Hold & release B slowly to fake deep sleep breaths.';
  }
}

syncDeviceCopy();
window.addEventListener('resize', () => {
  resizeCanvas();
  syncDeviceCopy();
});
if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
  const ro = new ResizeObserver(() => {
    resizeCanvas();
  });
  ro.observe(canvas.parentElement);
}
resizeCanvas();

// Touch & Mouse ergonomic hold pads
function bindHoldPad(el: HTMLButtonElement, kind: 'eyes' | 'breath'): void {
  const press = (ev: PointerEvent) => {
    ev.preventDefault();
    unlockAudioSticky();
    el.setPointerCapture?.(ev.pointerId);
    activePointers[kind].add(ev.pointerId);
    syncPadVisuals();
  };
  const release = (ev: PointerEvent) => {
    activePointers[kind].delete(ev.pointerId);
    syncPadVisuals();
  };
  el.addEventListener('pointerdown', press);
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('lostpointercapture', release);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

bindHoldPad(eyesPad, 'eyes');
bindHoldPad(breathPad, 'breath');

function syncPadVisuals(): void {
  const eyesHeld = activeKeys.eyes || activePointers.eyes.size > 0;
  const breathHeld = activeKeys.breath || activePointers.breath.size > 0;
  eyesPad.classList.toggle('active', eyesHeld);
  breathPad.classList.toggle('active', breathHeld);
  eyesPadSub.textContent = eyesHeld ? 'Eyes shut! Hold steady...' : 'Release to peek';
  breathPadSub.textContent = breathHeld ? 'Inhaling slowly...' : 'Hold inhale / release exhale';
  breathRing.style.transform = breathHeld ? 'scale(4.6)' : 'scale(1)';
}

// Keyboard controls
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if (e.code === 'Space') {
    e.preventDefault();
    unlockAudioSticky();
    activeKeys.eyes = true;
    syncPadVisuals();
  } else if (e.code === 'KeyB' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    unlockAudioSticky();
    activeKeys.breath = true;
    syncPadVisuals();
  } else if (e.code === 'KeyM') {
    const muted = audio.toggleMute();
    muteIcon.textContent = muted ? 'Muted' : 'BGM On';
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    activeKeys.eyes = false;
    syncPadVisuals();
  } else if (e.code === 'KeyB' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    activeKeys.breath = false;
    syncPadVisuals();
  }
});

// Recover automatically from iOS Safari AudioContext interruption on any user gesture
let audioEverUnlocked = false;
function unlockAudioSticky(): void {
  audioEverUnlocked = true;
  audio.unlock();
}
window.addEventListener(
  'pointerdown',
  () => {
    if (audioEverUnlocked && !audio.isMuted()) {
      audio.unlock();
    }
  },
  { passive: true }
);
window.addEventListener(
  'touchstart',
  () => {
    if (audioEverUnlocked && !audio.isMuted()) {
      audio.unlock();
    }
  },
  { passive: true }
);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    latestLiveSignal = null;
    latestLiveSignalReceivedAtMs = 0;
  }
});

// Header & Overlay Buttons
muteBtn.addEventListener('click', () => {
  unlockAudioSticky();
  const muted = audio.toggleMute();
  muteIcon.textContent = muted ? 'Muted' : 'BGM On';
});

micBtn.addEventListener('click', async () => {
  unlockAudioSticky();
  if (mic.isRunning()) {
    mic.stop();
    micBtn.classList.remove('live');
    micBtnLabel.textContent = 'Mic: OFF';
    micLevelBar.style.width = '0%';
    return;
  }
  micBtnLabel.textContent = 'Mic...';
  const res = await mic.start();
  if (res.ok) {
    micBtn.classList.add('live');
    micBtnLabel.textContent = 'Mic: ON';
    unlockAudioSticky();
  } else {
    micBtnLabel.textContent = 'Mic: OFF';
    qualityHint.textContent = res.error || 'Could not enable microphone.';
  }
});

function clearCelebration(): void {
  celebrationLayer.innerHTML = '';
  giftRevealBox.classList.remove('celebrating');
  revealedGiftCard.classList.remove('pop-in');
  newUnlockPill.classList.add('hidden');
}

function spawnCheerBurst(intensity: 'win' | 'unwrap'): void {
  const count = intensity === 'unwrap' ? 42 : 24;
  const glyphs = ['★', '✦', '❄', '✨'];
  const colors = ['#f5c85b', '#ff6b6b', '#7ae2b8', '#fff5d6', '#69b4ff', '#ff9f43'];
  const batch: HTMLElement[] = [];

  for (let i = 0; i < count; i++) {
    const el = document.createElement('span');
    const isRibbon = intensity === 'unwrap' ? i % 3 !== 0 : i % 2 === 0;
    el.className = isRibbon ? 'cheer-particle ribbon' : 'cheer-particle';
    const angle = Math.random() * Math.PI * 2;
    const dist = (intensity === 'unwrap' ? 110 : 85) + Math.random() * (intensity === 'unwrap' ? 210 : 140);
    const dx = Math.round(Math.cos(angle) * dist);
    const dy = Math.round(Math.sin(angle) * dist - 75);
    const rot = Math.round((Math.random() - 0.5) * 720);
    const dur = (1.35 + Math.random() * 0.75).toFixed(2);
    const color = colors[i % colors.length];

    el.style.setProperty('--dx', `${dx}px`);
    el.style.setProperty('--dy', `${dy}px`);
    el.style.setProperty('--rot', `${rot}deg`);
    el.style.setProperty('--dur', `${dur}s`);
    if (isRibbon) {
      el.style.background = color;
    } else {
      el.style.color = color;
      el.textContent = glyphs[i % glyphs.length];
    }
    celebrationLayer.appendChild(el);
    batch.push(el);
  }

  window.setTimeout(() => {
    for (const el of batch) {
      el.remove();
    }
  }, 2200);
}

function pickCheerLine(tier: GiftTier, peekScore: number): string {
  if (tier === 3) {
    return 'Ho ho ho! Oscar-worthy fake sleep. Even Rudolph is cheering!';
  }
  if (tier === 2) {
    return 'Nice sneaking! Santa loved those cozy snores!';
  }
  if (peekScore < 0.25) {
    return 'Sweet dreams! Cozy socks secured, try peeking next round for gold!';
  }
  return 'Warm toes and merry vibes! Peek a bit more next time for the big box!';
}

unwrapGiftBtn.addEventListener('click', () => {
  if (!pendingGift) return;
  unlockAudioSticky();
  const isNewUnlock = !getUnlockedGiftIds().includes(pendingGift.id);
  audio.playUnwrapCelebration();
  const rect = canvas.getBoundingClientRect();
  renderer.triggerConfettiBurst(rect.width || 640, rect.height || 480);
  spawnCheerBurst('unwrap');
  const unlocked = recordUnlockedGift(pendingGift.id);
  unwrapGiftBtn.classList.add('hidden');
  newUnlockPill.classList.toggle('hidden', !isNewUnlock);
  giftRevealBox.classList.add('celebrating');
  revealedGiftCard.classList.remove('pop-in');
  revealedGiftCard.classList.remove('hidden');
  void revealedGiftCard.offsetWidth;
  revealedGiftCard.classList.add('pop-in');
  endShelfBadge.textContent = `Shelf: ${unlocked.length} / ${ALL_COLLECTIBLES.length} Collected`;
  syncShelfButtonCount(unlocked.length);
});

playCameraBtn.addEventListener('click', () => {
  unlockAudioSticky();
  noCameraQrCard.classList.add('hidden');
  browserCamNotice.textContent =
    'Ready to try live hands-free play right now on your phone or laptop camera?';
  consentModal.classList.remove('hidden');
});

playBtn.addEventListener('click', () => {
  unlockAudioSticky();
  if (lastDesktopMode) {
    engine.setMode(lastDesktopMode);
  } else if (browserCam.isRunning()) {
    engine.setMode('browser-camera');
  } else {
    engine.setMode('web-manual');
  }
  updateModeBadge(engine.getMode());
  engine.startRound();
  clearCelebration();
  titleOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
});

replayBtn.addEventListener('click', () => {
  unlockAudioSticky();
  engine.setMode('web-replay');
  updateModeBadge('web-replay');
  engine.startRound({ skipCalibration: true });
  clearCelebration();
  titleOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
});

playAgainBtn.addEventListener('click', () => {
  unlockAudioSticky();
  endRoundToken += 1;
  clearCelebration();
  engine.startRound({
    skipCalibration:
      engine.getMode() !== 'smartspectra-local' &&
      engine.getMode() !== 'smartspectra-lan',
  });
  endOverlay.classList.add('hidden');
});

backTitleBtn.addEventListener('click', () => {
  endRoundToken += 1;
  clearCelebration();
  engine.returnToIdle();
  audio.setGameMood('IDLE');
  endOverlay.classList.add('hidden');
  titleOverlay.classList.remove('hidden');
});

playerNameInput.value = getSavedPlayerName();

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let lastSubmittedResult: LeaderboardResult | null = null;

function renderLeaderboard(res: LeaderboardResult): void {
  const scopeLabel =
    res.source === 'global' ? 'Global Holiday Leaderboard' : 'Local Device Board';
  lbSourceNote.textContent = `${scopeLabel} · ${res.totalPlayers} Players`;

  const rowHtml = (entry: LeaderboardResult['entries'][number], rank: number, extraClass = '') => {
    const tierLabel =
      entry.giftTier >= 3 ? 'Golden Box' : entry.giftTier === 2 ? 'Train' : entry.giftTier === 1 ? 'Socks' : 'Coal';
    return `<div class="lb-row ${rank === 1 ? 'top1' : ''} ${extraClass}">
      <span class="lb-rank">#${rank}</span>
      <span class="lb-name">${escapeHtml(entry.name)}</span>
      <span class="lb-tier">${tierLabel}</span>
      <span class="lb-score">${entry.score.toLocaleString()}</span>
    </div>`;
  };

  let html = res.entries.map((entry, idx) => rowHtml(entry, idx + 1)).join('');

  // Always show the player's exact rank below Top 12 if their latest score fell outside Top 12
  const matchingLast = lastSubmittedResult?.source === res.source ? lastSubmittedResult : null;
  const pinned = res.submitted ?? matchingLast?.submitted;
  const pinnedRank = res.rank ?? matchingLast?.rank;
  if (pinned && typeof pinnedRank === 'number' && pinnedRank > res.entries.length) {
    html += `<div class="lb-divider">Your Global Rank</div>`;
    html += rowHtml(pinned, pinnedRank, 'you');
  }
  lbList.innerHTML = html;
}

async function openLeaderboardModal(): Promise<void> {
  leaderboardModal.classList.remove('hidden');
  lbSourceNote.textContent = 'Loading scores...';
  const res = await fetchLeaderboard();
  if (lastSubmittedResult && lastSubmittedResult.source === res.source && !res.submitted) {
    renderLeaderboard({
      ...res,
      rank: lastSubmittedResult.rank,
      submitted: lastSubmittedResult.submitted,
    });
  } else {
    renderLeaderboard(res);
  }
}

function getShelfUnlockHint(gift: CollectibleGift): string {
  if (gift.tier === 0) return 'Get caught peeking to unlock';
  if (gift.tier === 1) return 'Finish a round with eyes shut';
  if (gift.tier === 2) return 'Peek during unpacking for Tier 2';
  return 'Unlock a Tier 3 Golden Box win';
}

function syncShelfButtonCount(count?: number): void {
  const total = ALL_COLLECTIBLES.length;
  const unlockedCount = typeof count === 'number' ? count : getUnlockedGiftIds().length;
  openShelfBtn.textContent = `Gift Shelf (${unlockedCount}/${total})`;
}

function renderGiftShelf(): void {
  const unlockedSet = new Set(getUnlockedGiftIds());
  const unlockedCount = unlockedSet.size;
  const total = ALL_COLLECTIBLES.length;
  shelfCountNote.textContent = `${unlockedCount} / ${total} Collected`;
  syncShelfButtonCount(unlockedCount);

  shelfGrid.innerHTML = ALL_COLLECTIBLES.map((gift) => {
    const isUnlocked = unlockedSet.has(gift.id);
    if (isUnlocked) {
      return `<div class="shelf-item unlocked">
        <span class="shelf-rarity">Tier ${gift.tier} · ${gift.rarity}</span>
        <div class="shelf-item-svg">${renderGiftSvg(gift.id)}</div>
        <strong class="shelf-item-name">${escapeHtml(gift.name)}</strong>
        <p class="shelf-item-note">${escapeHtml(gift.tag)}</p>
      </div>`;
    }
    return `<div class="shelf-item locked">
      <span class="shelf-rarity">Tier ${gift.tier} · ${gift.rarity}</span>
      <div class="shelf-mystery-icon" aria-hidden="true">?</div>
      <strong class="shelf-item-name">Locked Gift</strong>
      <p class="shelf-item-note">${escapeHtml(getShelfUnlockHint(gift))}</p>
    </div>`;
  }).join('');
}

function openShelfModal(): void {
  renderGiftShelf();
  shelfModal.classList.remove('hidden');
}

syncShelfButtonCount();

openShelfBtn.addEventListener('click', () => {
  openShelfModal();
});

endShelfBadge.addEventListener('click', () => {
  openShelfModal();
});

closeShelfBtn.addEventListener('click', () => {
  shelfModal.classList.add('hidden');
});

openLeaderboardBtn.addEventListener('click', () => {
  void openLeaderboardModal();
});

endBoardBtn.addEventListener('click', () => {
  void openLeaderboardModal();
});

closeLeaderboardBtn.addEventListener('click', () => {
  leaderboardModal.classList.add('hidden');
});

postScoreBtn.addEventListener('click', async () => {
  const token = endRoundToken;
  const snapshot = {
    name: playerNameInput.value,
    score: lastRoundScore,
    giftTier: lastRoundGiftTier,
    mode: lastRoundModeLabel,
  };
  postScoreBtn.disabled = true;
  postScoreBtn.textContent = 'Posting...';
  postScoreStatus.classList.add('hidden');
  try {
    const res = await submitScore(snapshot);
    if (token !== endRoundToken) return;
    lastSubmittedResult = res;
    renderLeaderboard(res);
    postScoreStatus.classList.remove('hidden');
    const prefix = res.source === 'global' ? 'Global Rank' : 'Local Rank';
    postScoreStatus.textContent =
      typeof res.rank === 'number'
        ? `Posted! ${prefix} #${res.rank} of ${res.totalPlayers}`
        : `Score saved (${res.totalPlayers} players)`;
    postScoreBtn.disabled = true;
    postScoreBtn.textContent = 'Posted';
  } catch {
    if (token !== endRoundToken) return;
    postScoreStatus.classList.remove('hidden');
    postScoreStatus.textContent = 'Could not post score. Please try again.';
    postScoreBtn.disabled = false;
    postScoreBtn.textContent = 'Retry Post';
  }
});

cameraBtn.addEventListener('click', () => {
  unlockAudioSticky();
  if (lastDesktopMode || browserCam.isRunning()) {
    stopAllCameras();
    return;
  }
  noCameraQrCard.classList.add('hidden');
  browserCamNotice.textContent =
    'Ready to try live hands-free play right now on your phone or laptop camera?';
  consentModal.classList.remove('hidden');
});

closeConsentBtn.addEventListener('click', () => consentModal.classList.add('hidden'));

stayManualBtn.addEventListener('click', () => {
  unlockAudioSticky();
  endRoundToken += 1;
  consentModal.classList.add('hidden');
  engine.setMode('web-manual');
  updateModeBadge('web-manual');
  engine.startRound();
  titleOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
});

useReplayBtn.addEventListener('click', () => {
  unlockAudioSticky();
  endRoundToken += 1;
  consentModal.classList.add('hidden');
  engine.setMode('web-replay');
  updateModeBadge('web-replay');
  engine.startRound({ skipCalibration: true });
  titleOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
});

startBrowserCamBtn.addEventListener('click', async () => {
  unlockAudioSticky();
  startBrowserCamBtn.disabled = true;
  startBrowserCamBtn.textContent = 'Opening Camera...';
  noCameraQrCard.classList.add('hidden');

  try {
    normalizer.reset();
    const res = await browserCam.start(cameraCaptureVideo);
    if (!res.ok) {
      browserCamNotice.textContent = res.message || 'Could not start camera.';
      if (res.errorCode === 'NO_CAMERA') {
        const publicUrl = 'https://fakeasleep.netlify.app';
        phonePlayQrImg.src = await QRCode.toDataURL(publicUrl, { width: 180, margin: 1 });
        noCameraQrCard.classList.remove('hidden');
      }
      return;
    }

    // Keep camera video hidden (no face preview shown) while processing frames offscreen
    engine.setMode('browser-camera');
    updateModeBadge('browser-camera');
    updateCameraButton(true);
    consentModal.classList.add('hidden');
    engine.startRound({ skipCalibration: true });
    titleOverlay.classList.add('hidden');
    endOverlay.classList.add('hidden');
    // Re-unlock AudioContext AFTER getUserMedia({video:true}) resolves on iOS Safari
    unlockAudioSticky();
  } finally {
    startBrowserCamBtn.disabled = false;
    startBrowserCamBtn.textContent = 'Allow Camera (On-Device)';
  }
});

startLocalCamBtn.addEventListener('click', async () => {
  if (!desktop) return;
  unlockAudioSticky();
  startLocalCamBtn.disabled = true;
  startLocalCamBtn.textContent = 'Starting...';
  try {
    const apiKey = apiKeyInput.value.trim() || undefined;
    normalizer.reset();
    const res = await desktop.startLocalSdk({ apiKey });
    if (!res.ok) {
      envKeyStatus.textContent = res.error ? `Error: ${res.error}` : 'Failed to start SDK';
      return;
    }
    lastDesktopMode = 'smartspectra-local';
    engine.setMode('smartspectra-local');
    updateModeBadge('smartspectra-local');
    updateCameraButton(true);
    consentModal.classList.add('hidden');
    engine.startRound();
    titleOverlay.classList.add('hidden');
    endOverlay.classList.add('hidden');
  } finally {
    startLocalCamBtn.disabled = false;
    startLocalCamBtn.textContent = 'Use Desktop Webcam';
  }
});

startLanCamBtn.addEventListener('click', async () => {
  if (!desktop) return;
  unlockAudioSticky();
  const apiKey = apiKeyInput.value.trim() || undefined;
  consentModal.classList.add('hidden');
  lanModal.classList.remove('hidden');
  normalizer.reset();
  const status = await desktop.startLanBridge({ apiKey });
  renderLanStatus(status);
  if (status.running) {
    lastDesktopMode = 'smartspectra-lan';
    engine.setMode('smartspectra-lan');
    updateModeBadge('smartspectra-lan');
    updateCameraButton(true);
  }
});

lanStartGameBtn.addEventListener('click', () => {
  unlockAudioSticky();
  endRoundToken += 1;
  lanModal.classList.add('hidden');
  engine.startRound();
  titleOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
});

lanStopBtn.addEventListener('click', async () => {
  stopAllCameras();
  lanModal.classList.add('hidden');
});

function renderLanStatus(status: LanStatus): void {
  if (status.qrDataUrl) {
    lanQrImg.src = status.qrDataUrl;
  }
  lanUrlText.textContent = status.url ?? (status.error ? `Error: ${status.error}` : 'Starting...');
  if (status.phoneConnected) {
    lanStatusText.textContent = `Phone connected! Streaming at ~${status.fps} fps`;
  } else if (status.running) {
    lanStatusText.textContent = 'Waiting for phone to open link and allow camera...';
  } else {
    lanStatusText.textContent = status.error ?? 'Bridge stopped.';
  }
}

function drawWaveform(history: number[], calmScore: number, qualityOk: boolean): void {
  if (!waveCtx) return;
  const w = waveCanvas.width;
  const h = waveCanvas.height;
  waveCtx.clearRect(0, 0, w, h);

  waveCtx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  waveCtx.lineWidth = 1;
  waveCtx.beginPath();
  waveCtx.moveTo(0, h / 2);
  waveCtx.lineTo(w, h / 2);
  waveCtx.stroke();

  if (history.length < 2) {
    waveCtx.fillStyle = 'rgba(181, 195, 214, 0.55)';
    waveCtx.font = '12px system-ui, sans-serif';
    waveCtx.textAlign = 'center';
    waveCtx.fillText('Breathing wave will appear here', w / 2, h / 2 + 4);
    return;
  }

  let maxAbs = 0.6;
  for (const v of history) {
    if (Math.abs(v) > maxAbs) maxAbs = Math.abs(v);
  }

  waveCtx.strokeStyle = !qualityOk ? '#f5b041' : calmScore > 0.45 ? '#7ae2b8' : '#ffd166';
  waveCtx.lineWidth = 2.5;
  waveCtx.lineJoin = 'round';
  waveCtx.beginPath();
  history.forEach((v, i) => {
    const x = (i / (history.length - 1)) * w;
    const y = h / 2 - (v / maxAbs) * (h * 0.38);
    if (i === 0) waveCtx.moveTo(x, y);
    else waveCtx.lineTo(x, y);
  });
  waveCtx.stroke();
}

function updateUI(snap: GameSnapshot): void {
  progressBar.style.width = `${Math.round(snap.deliveryProgress * 100)}%`;
  progressPct.textContent = `${Math.round(snap.deliveryProgress * 100)}%`;
  peekBar.style.width = `${Math.round(snap.peekScore * 100)}%`;
  peekPct.textContent = `${Math.round(snap.peekScore * 100)}%`;
  trustBar.style.width = `${Math.round(snap.sleepTrust * 100)}%`;
  trustPct.textContent = `${Math.round(snap.sleepTrust * 100)}%`;
  suspicionBar.style.width = `${Math.round(snap.suspicion * 100)}%`;
  suspicionPct.textContent = `${Math.round(snap.suspicion * 100)}%`;

  const giftInfo = GIFT_TIERS[snap.giftTier];
  currentGiftName.textContent = giftInfo.name;
  currentScoreInline.textContent = `${snap.score.toLocaleString()} pts`;
  tierDots.forEach((dot, idx) => {
    dot.classList.toggle('active', idx + 1 <= snap.giftTier);
  });

  sigEyes.textContent = snap.signal.eyesClosed ? 'SHUT' : 'OPEN';
  sigEyes.className = `sig-val ${snap.signal.eyesClosed ? 'ok' : ''}`;
  sigTalk.textContent = snap.signal.talking ? 'TALKING!' : 'QUIET';
  sigTalk.className = `sig-val ${snap.signal.talking ? 'alert' : 'ok'}`;
  sigPulse.textContent =
    snap.signal.pulseBpm !== null ? `${Math.round(snap.signal.pulseBpm)} bpm` : '-- bpm';
  sigBreath.textContent = `${Math.round(snap.signal.breathingCalmScore * 100)}%`;
  sigBreath.className = `sig-val ${snap.signal.breathingCalmScore > 0.45 ? 'ok' : ''}`;

  qualityPill.textContent = snap.signal.qualityOk ? 'Signal OK' : 'Paused';
  qualityPill.classList.toggle('warn', !snap.signal.qualityOk);
  qualityHint.textContent = snap.signal.qualityHint;

  // Mobile HUD pills
  mEyesPill.innerHTML = `Eyes: <strong>${snap.signal.eyesClosed ? 'SHUT' : 'OPEN'}</strong>`;
  mEyesPill.className = `mini-pill ${snap.signal.eyesClosed ? 'ok' : ''}`;
  mBreathPill.innerHTML = `Calm: <strong>${Math.round(snap.signal.breathingCalmScore * 100)}%</strong>`;
  mBreathPill.className = `mini-pill ${snap.signal.breathingCalmScore > 0.45 ? 'ok' : ''}`;
  mPulsePill.innerHTML = `Score: <strong>${snap.score}</strong>`;
  mTrustPill.innerHTML = `Gift: <strong>${giftInfo.shortLabel}</strong>`;

  const isManual = snap.mode === 'web-manual';
  touchControls.classList.toggle('hidden', !isManual);
  eyesPad.classList.toggle('hidden', !isManual);
  breathPad.classList.toggle('hidden', !isManual);
  handsFreeTip.classList.add('hidden');
  touchControls.style.opacity = '1';

  const waveHistory =
    snap.mode === 'smartspectra-local' ||
    snap.mode === 'smartspectra-lan' ||
    snap.mode === 'browser-camera'
      ? normalizer.getWaveformHistory()
      : snap.waveformHistory;
  drawWaveform(waveHistory, snap.signal.breathingCalmScore, snap.signal.qualityOk);

  audio.setFireIntensity(0.3 + snap.suspicion * 0.6);

  if (snap.santaState !== lastRenderedState) {
    lastRenderedState = snap.santaState;
    endRoundToken += 1;
    if (snap.santaState === 'DROPPED_GIFT' || snap.santaState === 'CAUGHT') {
      const won = snap.santaState === 'DROPPED_GIFT';
      const gift = pickGiftForTier(snap.giftTier, getUnlockedGiftIds());
      pendingGift = gift;
      endEyebrow.textContent = won ? 'Merry Christmas' : 'Caught Peeking';
      endTitle.textContent = won ? 'Santa dropped your gift!' : 'Busted! Up the chimney!';
      endGiftTag.textContent = `Tier ${snap.giftTier} · ${gift.rarity} · Virtual Trophy`;
      endGiftSvg.innerHTML = renderGiftSvg(gift.id);
      endGiftName.textContent = gift.name;
      endGiftTagLine.textContent = gift.tag;
      endGiftDesc.textContent = snap.caughtReason ?? gift.note;
      const unlockedCount = won ? getUnlockedGiftIds().length : recordUnlockedGift(gift.id).length;
      endShelfBadge.textContent = `Shelf: ${unlockedCount} / ${ALL_COLLECTIBLES.length} Collected`;
      syncShelfButtonCount(unlockedCount);
      endScore.textContent = snap.score.toLocaleString();
      endPeek.textContent = `${Math.round(snap.peekScore * 100)}%`;
      endTrust.textContent = `${Math.round(snap.sleepTrust * 100)}%`;
      endBest.textContent = GIFT_TIERS[snap.bestGiftTier].shortLabel;

      lastRoundScore = snap.score;
      lastRoundGiftTier = snap.giftTier;
      lastRoundModeLabel = modeBadge.textContent || 'Web';
      postScoreBtn.disabled = false;
      postScoreBtn.textContent = 'Post Score';
      postScoreStatus.classList.add('hidden');

      if (won) {
        endCheerBanner.textContent = pickCheerLine(snap.giftTier, snap.peekScore);
        endCheerBanner.classList.remove('hidden');
        newUnlockPill.classList.add('hidden');
        giftRevealBox.classList.remove('celebrating');
        revealedGiftCard.classList.remove('pop-in');
        unwrapGiftBtn.classList.remove('hidden');
        revealedGiftCard.classList.add('hidden');
        const rect = canvas.getBoundingClientRect();
        renderer.triggerConfettiBurst(rect.width || 640, rect.height || 480);
        spawnCheerBurst('win');
      } else {
        endCheerBanner.classList.add('hidden');
        newUnlockPill.classList.add('hidden');
        giftRevealBox.classList.remove('celebrating');
        revealedGiftCard.classList.remove('pop-in');
        unwrapGiftBtn.classList.add('hidden');
        revealedGiftCard.classList.remove('hidden');
      }
      endOverlay.classList.remove('hidden');
    }
  }
}

function loop(nowMs: number): void {
  const dtMs = Math.min(64, Math.max(0, nowMs - lastFrameTime));
  lastFrameTime = nowMs;

  const { w, h } = resizeCanvas();
  const micSample = mic.sample(nowMs);
  micLevelBar.style.width = `${Math.round(micSample.level * 100)}%`;

  const activeMode = engine.getMode();
  const freshnessWindowMs =
    activeMode === 'smartspectra-local' || activeMode === 'smartspectra-lan'
      ? 4000
      : 1500;
  const liveSignalFresh =
    latestLiveSignal !== null && nowMs - latestLiveSignalReceivedAtMs <= freshnessWindowMs
      ? latestLiveSignal
      : null;

  const snap = engine.step(dtMs, nowMs, {
    manualEyesClosed: activeKeys.eyes || activePointers.eyes.size > 0,
    manualInhaling: activeKeys.breath || activePointers.breath.size > 0,
    manualTalking: false,
    micTalking: micSample.talking,
    liveSignal: liveSignalFresh,
  });

  if (w > 0 && h > 0) {
    renderer.render(ctx, w, h, dtMs, snap);
  }
  updateUI(snap);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
