export type SignalSourceMode =
  | 'smartspectra-local'
  | 'smartspectra-lan'
  | 'browser-camera'
  | 'web-manual'
  | 'web-replay';

export type SantaState =
  | 'IDLE'
  | 'CALIBRATING'
  | 'ENTERING'
  | 'UNPACKING'
  | 'SUSPICIOUS'
  | 'INSPECTING'
  | 'DROPPED_GIFT'
  | 'CAUGHT';

export type GiftTier = 0 | 1 | 2 | 3;

export interface GiftTierInfo {
  tier: GiftTier;
  name: string;
  shortLabel: string;
  description: string;
}

export const GIFT_TIERS: Record<GiftTier, GiftTierInfo> = {
  0: {
    tier: 0,
    name: 'Lump of Coal',
    shortLabel: 'Coal',
    description: 'Santa heard you peeking. Still festive, technically.',
  },
  1: {
    tier: 1,
    name: 'Cozy Knit Socks',
    shortLabel: 'Socks',
    description: 'Warm, safe, slightly suspicious.',
  },
  2: {
    tier: 2,
    name: 'Wooden Toy Train',
    shortLabel: 'Train',
    description: 'Santa mostly bought the fake snores!',
  },
  3: {
    tier: 3,
    name: 'Giant Golden Mystery Box',
    shortLabel: 'Golden Box',
    description: 'Oscar-worthy fake sleep. Jackpot under the tree!',
  },
};

export interface SignalSample {
  timestampMs: number;
  qualityOk: boolean;
  qualityHint: string;
  eyesClosed: boolean;
  eyeOpenness: number; // 0 = shut, 1 = wide open
  blinking: boolean;
  talking: boolean;
  breathingTrace: number | null;
  breathingRateBpm: number | null;
  breathingCalmScore: number; // 0..1, rises only on real slow rhythmic wave
  pulseBpm: number | null;
  pulseBaselineBpm: number | null;
  pulseDelta: number;
}

export interface ScorePopup {
  id: number;
  text: string;
  color: string;
  xFrac: number;
  yFrac: number;
}

export interface ScoreBreakdown {
  peekPts: number;
  sleepPts: number;
  clutchPts: number;
  giftBonus: number;
  quietBonus: number;
}

export interface GameSnapshot {
  mode: SignalSourceMode;
  santaState: SantaState;
  santaStateElapsedMs: number;
  roundElapsedMs: number;
  roundDurationMs: number;
  deliveryProgress: number; // 0..1
  sleepTrust: number; // 0..1
  peekScore: number; // 0..1 (earned only by daring to peek while Santa unpacks)
  peekCount: number;
  suspicion: number; // 0..1
  score: number;
  scoreBreakdown: ScoreBreakdown;
  latestPopup: ScorePopup | null;
  giftTier: GiftTier;
  pausedByQuality: boolean;
  statusMessage: string;
  subMessage: string;
  signal: SignalSample;
  waveformHistory: number[];
  zzzEvents: number; // increments whenever a deep exhale earns trust
  caughtReason: string | null;
  calibratedSeconds: number;
  calibrationTargetSeconds: number;
  bestGiftTier: GiftTier;
  roundsWon: number;
}

export interface LanStatus {
  running: boolean;
  url: string | null;
  qrDataUrl: string | null;
  phoneConnected: boolean;
  fps: number;
  error: string | null;
}

export interface DesktopBridge {
  isElectron: true;
  hasEnvApiKey: () => Promise<boolean>;
  getCameraCount?: () => Promise<number>;
  startLocalSdk: (options: { apiKey?: string; deviceIndex?: number }) => Promise<{ ok: boolean; error?: string }>;
  stopSdk: () => Promise<void>;
  startLanBridge: (options: { apiKey?: string }) => Promise<LanStatus>;
  stopLanBridge: () => Promise<void>;
  sendCustomFrame?: (payload: {
    data: Uint8Array;
    width: number;
    height: number;
    stride: number;
    timestampUs: number;
    pixelFormat: 'rgba' | 'rgb';
  }) => void;
  onMetrics: (cb: (payload: RawNormalizedPayload) => void) => () => void;
  onStatus: (cb: (payload: DesktopSdkStatus) => void) => () => void;
  onLanStatus: (cb: (status: LanStatus) => void) => () => void;
}

export interface DesktopSdkStatus {
  running: boolean;
  mode: 'smartspectra-local' | 'smartspectra-lan' | null;
  hint: string;
  qualityOk: boolean;
  error?: string;
}

export interface RawNormalizedPayload {
  timestampMs: number;
  source: 'smartspectra-local' | 'smartspectra-lan' | 'browser-camera';
  qualityOk: boolean;
  qualityHint: string;
  eyesClosed: boolean | null;
  eyeOpenness: number | null;
  blinking: boolean;
  talking: boolean;
  breathingTrace: number | null;
  breathingTraceBatch?: number[] | null;
  breathingRateBpm: number | null;
  pulseBpm: number | null;
  expressionName?: string | null;
  faceStable?: boolean;
}

declare global {
  interface Window {
    fakeAsleepDesktop?: DesktopBridge;
  }
}
