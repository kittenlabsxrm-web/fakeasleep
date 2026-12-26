export interface LeaderboardEntry {
  name: string;
  score: number;
  giftTier: number;
  mode: string;
  createdAt: string;
}

export interface LeaderboardResult {
  entries: LeaderboardEntry[];
  totalPlayers: number;
  source: 'global' | 'local';
  rank?: number | null;
  submitted?: LeaderboardEntry | null;
}

const LOCAL_KEY = 'fakeasleep_local_leaderboard';
const LOCAL_SCORES_KEY = 'fakeasleep_local_scores';
const NAME_KEY = 'fakeasleep_player_name';
const REMOTE_API = 'https://fakeasleep.netlify.app/api/leaderboard';

const SEED_ENTRIES: LeaderboardEntry[] = [
  { name: "Santa's Cat", score: 3850, giftTier: 3, mode: 'Demo', createdAt: '2026-12-24T22:00:00Z' },
  { name: 'Rudolph', score: 3120, giftTier: 3, mode: 'Demo', createdAt: '2026-12-24T22:15:00Z' },
  { name: 'Elf #42', score: 2480, giftTier: 2, mode: 'Demo', createdAt: '2026-12-24T22:30:00Z' },
  { name: 'Frosty', score: 1750, giftTier: 2, mode: 'Demo', createdAt: '2026-12-24T22:45:00Z' },
  { name: 'Sleepy Kid', score: 920, giftTier: 1, mode: 'Demo', createdAt: '2026-12-24T23:00:00Z' },
];

function resolveApiUrl(): string {
  if (typeof window !== 'undefined' && window.location?.protocol === 'file:') {
    return REMOTE_API;
  }
  return '/api/leaderboard';
}

export function getSavedPlayerName(): string {
  if (typeof window === 'undefined' || !window.localStorage) return '';
  try {
    return window.localStorage.getItem(NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(NAME_KEY, name.trim().slice(0, 16));
  } catch {
    // ignore storage errors
  }
}

function readLocalBoard(): LeaderboardEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return [...SEED_ENTRIES];
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (!raw) return [...SEED_ENTRIES];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...SEED_ENTRIES];
  } catch {
    return [...SEED_ENTRIES];
  }
}

function readLocalScores(fallbackEntries: LeaderboardEntry[]): number[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallbackEntries.map((e) => e.score);
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_SCORES_KEY);
    if (!raw) return fallbackEntries.map((e) => e.score);
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length >= fallbackEntries.length
      ? parsed
      : fallbackEntries.map((e) => e.score);
  } catch {
    return fallbackEntries.map((e) => e.score);
  }
}

function writeLocalState(entries: LeaderboardEntry[], scores: number[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(entries));
    window.localStorage.setItem(LOCAL_SCORES_KEY, JSON.stringify(scores));
  } catch {
    // ignore storage errors
  }
}

async function fetchWithTimeout(url: string, init?: RequestInit, timeoutMs = 4000): Promise<Response> {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(id);
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardResult> {
  try {
    const res = await fetchWithTimeout(resolveApiUrl());
    if (res.ok) {
      const data = (await res.json()) as {
        entries?: LeaderboardEntry[];
        totalPlayers?: number;
      };
      if (Array.isArray(data.entries)) {
        return {
          entries: data.entries,
          totalPlayers:
            typeof data.totalPlayers === 'number'
              ? data.totalPlayers
              : data.entries.length,
          source: 'global',
        };
      }
    }
  } catch {
    // Graceful local fallback on Vite dev or offline preview
  }
  const local = readLocalBoard();
  const scores = readLocalScores(local);
  return { entries: local, totalPlayers: scores.length, source: 'local' };
}

export async function submitScore(payload: {
  name: string;
  score: number;
  giftTier: number;
  mode: string;
}): Promise<LeaderboardResult> {
  const cleanName = payload.name.trim().slice(0, 16) || 'Holiday Sneak';
  const cleanScore = Math.max(0, Math.min(9999, Math.round(payload.score)));
  const cleanTier = Math.max(0, Math.min(3, Math.round(payload.giftTier)));
  savePlayerName(cleanName);

  try {
    const res = await fetchWithTimeout(resolveApiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cleanName,
        score: cleanScore,
        giftTier: cleanTier,
        mode: payload.mode.slice(0, 20),
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        entries?: LeaderboardEntry[];
        rank?: number | null;
        totalPlayers?: number;
        submitted?: LeaderboardEntry | null;
      };
      if (Array.isArray(data.entries)) {
        return {
          entries: data.entries,
          totalPlayers:
            typeof data.totalPlayers === 'number'
              ? data.totalPlayers
              : data.entries.length,
          rank: data.rank ?? null,
          submitted: data.submitted ?? null,
          source: 'global',
        };
      }
    }
  } catch {
    // Fallback below
  }

  const entry: LeaderboardEntry = {
    name: cleanName,
    score: cleanScore,
    giftTier: cleanTier,
    mode: payload.mode.slice(0, 20),
    createdAt: new Date().toISOString(),
  };
  const baseBoard = readLocalBoard();
  const baseScores = readLocalScores(baseBoard);
  const nextScores = [...baseScores, cleanScore].sort((a, b) => b - a).slice(0, 5000);
  const rank = nextScores.filter((s) => s > cleanScore).length + 1;
  const nextBoard = [...baseBoard, entry].sort((a, b) => b.score - a.score).slice(0, 12);
  writeLocalState(nextBoard, nextScores);
  return {
    entries: nextBoard,
    totalPlayers: nextScores.length,
    rank,
    submitted: entry,
    source: 'local',
  };
}
