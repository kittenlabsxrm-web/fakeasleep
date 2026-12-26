import { getStore } from '@netlify/blobs';

interface LeaderboardEntry {
  name: string;
  score: number;
  giftTier: number;
  mode: string;
  createdAt: string;
}

const SEED_ENTRIES: LeaderboardEntry[] = [
  { name: "Santa's Cat", score: 3850, giftTier: 3, mode: 'Demo', createdAt: '2026-12-24T22:00:00Z' },
  { name: 'Rudolph', score: 3120, giftTier: 3, mode: 'Demo', createdAt: '2026-12-24T22:15:00Z' },
  { name: 'Elf #42', score: 2480, giftTier: 2, mode: 'Demo', createdAt: '2026-12-24T22:30:00Z' },
  { name: 'Frosty', score: 1750, giftTier: 2, mode: 'Demo', createdAt: '2026-12-24T22:45:00Z' },
  { name: 'Sleepy Kid', score: 920, giftTier: 1, mode: 'Demo', createdAt: '2026-12-24T23:00:00Z' },
];

interface LeaderboardBoard {
  top12: LeaderboardEntry[];
  scores: number[];
  totalCount: number;
}

const MAX_SCORES = 5000;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export const config = {
  path: '/api/leaderboard',
};

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Holiday Sneak';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9 _\-.!\u4e00-\u9fff]/g, '').slice(0, 16);
  return cleaned || 'Holiday Sneak';
}

function sanitizeMode(raw: unknown): string {
  if (typeof raw !== 'string') return 'Web';
  return raw.trim().replace(/[^a-zA-Z0-9 _\-]/g, '').slice(0, 20) || 'Web';
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function readBoard(store: ReturnType<typeof getStore>): Promise<LeaderboardBoard> {
  const savedBoard = (await store.get('board', { type: 'json' })) as Partial<LeaderboardBoard> | null;
  if (savedBoard && Array.isArray(savedBoard.top12) && savedBoard.top12.length > 0) {
    const top12 = savedBoard.top12;
    const scores =
      Array.isArray(savedBoard.scores) && savedBoard.scores.length >= top12.length
        ? savedBoard.scores
        : top12.map((e) => e.score);
    const totalCount =
      typeof savedBoard.totalCount === 'number' && Number.isFinite(savedBoard.totalCount)
        ? Math.max(savedBoard.totalCount, scores.length)
        : scores.length;
    return { top12, scores, totalCount };
  }

  // Backward-compatible read fallback to legacy top12 + scores keys
  const savedTop = (await store.get('top12', { type: 'json' })) as LeaderboardEntry[] | null;
  const savedScores = (await store.get('scores', { type: 'json' })) as number[] | null;
  const top12 = Array.isArray(savedTop) && savedTop.length > 0 ? savedTop : [...SEED_ENTRIES];
  const scores =
    Array.isArray(savedScores) && savedScores.length >= top12.length
      ? savedScores
      : top12.map((e) => e.score);
  return { top12, scores, totalCount: scores.length };
}

export default async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  try {
    const store = getStore('fakeasleep-leaderboard');

    if (req.method === 'GET') {
      const board = await readBoard(store);
      return jsonResponse({
        entries: board.top12,
        totalPlayers: board.totalCount,
        source: 'global',
      });
    }

    if (req.method === 'POST') {
      let rawPayload: unknown;
      try {
        rawPayload = await req.json();
      } catch {
        return jsonResponse({ error: 'Invalid JSON body' }, 400);
      }

      if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
        return jsonResponse({ error: 'Invalid JSON object' }, 400);
      }
      const payload = rawPayload as Record<string, unknown>;

      const name = sanitizeName(payload.name);
      const rawScore = Number(payload.score);
      const score = Number.isFinite(rawScore)
        ? Math.max(0, Math.min(9999, Math.round(rawScore)))
        : 0;
      const rawTier = Number(payload.giftTier);
      const giftTier = Number.isFinite(rawTier)
        ? Math.max(0, Math.min(3, Math.round(rawTier)))
        : 0;
      const mode = sanitizeMode(payload.mode);

      const newEntry: LeaderboardEntry = {
        name,
        score,
        giftTier,
        mode,
        createdAt: new Date().toISOString(),
      };

      const board = await readBoard(store);

      const nextScores = [...board.scores, score]
        .sort((a, b) => b - a)
        .slice(0, MAX_SCORES);

      const totalPlayers = Math.max(board.totalCount + 1, nextScores.length);

      // Exact global rank even when score is outside Top 12
      const rank = Math.min(totalPlayers, nextScores.filter((s) => s > score).length + 1);

      const nextTop = [...board.top12, newEntry]
        .sort((a, b) => b.score - a.score)
        .slice(0, 12);

      await store.setJSON('board', {
        top12: nextTop,
        scores: nextScores,
        totalCount: totalPlayers,
      } satisfies LeaderboardBoard);

      return jsonResponse({
        entries: nextTop,
        rank,
        totalPlayers,
        submitted: newEntry,
        source: 'global',
      });
    }

    return jsonResponse({ error: 'Method not allowed' }, 405);
  } catch {
    return jsonResponse(
      {
        error: 'Leaderboard temporarily unavailable',
        source: 'unavailable',
      },
      503
    );
  }
};
