import type { GiftTier } from './types.ts';

export type CollectibleGiftId =
  | 'coal'
  | 'socks'
  | 'train'
  | 'silent-keeb'
  | 'space-cat'
  | 'cocoa-mug'
  | 'sleep-medal';

export interface CollectibleGift {
  id: CollectibleGiftId;
  tier: GiftTier;
  name: string;
  tag: string;
  note: string;
  rarity: 'Naughty' | 'Cozy' | 'Rare' | 'Legendary';
}

export const ALL_COLLECTIBLES: readonly CollectibleGift[] = [
  {
    id: 'coal',
    tier: 0,
    name: 'Festive Charcoal Briquette',
    tag: 'From Santa: Better luck next year!',
    note: 'Nice try! Santa spotted your eyes wide open.',
    rarity: 'Naughty',
  },
  {
    id: 'socks',
    tier: 1,
    name: 'Emergency Nordic Wool Socks',
    tag: 'From Santa: Sweet dreams!',
    note: 'Warm toes, zero sneaking. Try peeking while my back is turned!',
    rarity: 'Cozy',
  },
  {
    id: 'train',
    tier: 2,
    name: 'Midnight Express Toy Train',
    tag: 'From Santa: Well played!',
    note: 'Solid peeking skills. Deeper slow breaths unlock the Golden Box!',
    rarity: 'Rare',
  },
  {
    id: 'silent-keeb',
    tier: 3,
    name: 'Silent-Switch Mechanical Keyboard',
    tag: 'From Santa: Keep shipping!',
    note: 'Built for coding at 2 AM without waking a single reindeer.',
    rarity: 'Legendary',
  },
  {
    id: 'space-cat',
    tier: 3,
    name: '8-BPM Space-Cat Plushie',
    tag: 'From Santa: Master fake-sleeper!',
    note: 'Purrs at the exact slow cadence of Oscar-worthy fake sleep.',
    rarity: 'Legendary',
  },
  {
    id: 'cocoa-mug',
    tier: 3,
    name: 'Infinite Hot Cocoa Mug',
    tag: 'From Santa: Stay cozy!',
    note: 'Always the exact marshmallow temperature through every midnight sprint.',
    rarity: 'Legendary',
  },
  {
    id: 'sleep-medal',
    tier: 3,
    name: 'Golden Master-Sleeper Medal',
    tag: 'From Santa: Hall of Fame!',
    note: 'Certified 2026 Christmas Eve Fake-Sleep Champion.',
    rarity: 'Legendary',
  },
];

const STORAGE_KEY = 'fakeasleep_unlocked_gifts';

export function getUnlockedGiftIds(): CollectibleGiftId[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordUnlockedGift(id: CollectibleGiftId): CollectibleGiftId[] {
  const existing = new Set(getUnlockedGiftIds());
  existing.add(id);
  const next = Array.from(existing);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  }
  return next;
}

export function pickGiftForTier(tier: GiftTier, alreadyUnlocked: CollectibleGiftId[] = []): CollectibleGift {
  if (tier === 0) return ALL_COLLECTIBLES[0];
  if (tier === 1) return ALL_COLLECTIBLES[1];
  if (tier === 2) return ALL_COLLECTIBLES[2];

  const pool = ALL_COLLECTIBLES.filter((g) => g.tier === 3);
  const uncollected = pool.filter((g) => !alreadyUnlocked.includes(g.id));
  const candidates = uncollected.length > 0 ? uncollected : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function renderGiftSvg(id: CollectibleGiftId): string {
  switch (id) {
    case 'coal':
      return `<svg viewBox="0 0 120 100" width="108" height="90" aria-hidden="true">
        <ellipse cx="60" cy="84" rx="38" ry="9" fill="rgba(0,0,0,0.35)"/>
        <polygon points="30,74 42,36 74,30 92,56 80,78 44,80" fill="#2b2d38" stroke="#484b5c" stroke-width="2"/>
        <polygon points="42,36 74,30 66,52 44,54" fill="#3f4354"/>
        <circle cx="52" cy="56" r="3" fill="#fff"/>
        <circle cx="70" cy="56" r="3" fill="#fff"/>
        <path d="M55 68 Q61 62 67 68" stroke="#ff9b85" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      </svg>`;
    case 'socks':
      return `<svg viewBox="0 0 120 100" width="108" height="90" aria-hidden="true">
        <ellipse cx="60" cy="88" rx="36" ry="8" fill="rgba(0,0,0,0.3)"/>
        <g transform="rotate(-12 45 50)">
          <rect x="28" y="18" width="26" height="50" rx="6" fill="#c93b3b"/>
          <ellipse cx="48" cy="68" rx="18" ry="12" fill="#c93b3b"/>
          <rect x="28" y="38" width="26" height="9" fill="#f7e08a"/>
          <rect x="25" y="14" width="32" height="12" rx="4" fill="#faf3e4"/>
        </g>
        <g transform="rotate(10 76 50)">
          <rect x="64" y="20" width="26" height="50" rx="6" fill="#2b7a52"/>
          <ellipse cx="84" cy="70" rx="18" ry="12" fill="#2b7a52"/>
          <rect x="64" y="40" width="26" height="9" fill="#faf3e4"/>
          <rect x="61" y="16" width="32" height="12" rx="4" fill="#faf3e4"/>
        </g>
      </svg>`;
    case 'train':
      return `<svg viewBox="0 0 120 100" width="108" height="90" aria-hidden="true">
        <ellipse cx="60" cy="86" rx="46" ry="8" fill="rgba(0,0,0,0.32)"/>
        <rect x="18" y="46" width="32" height="28" rx="4" fill="#c6363c"/>
        <rect x="46" y="54" width="52" height="20" rx="4" fill="#2c7a53"/>
        <rect x="78" y="34" width="14" height="22" rx="2" fill="#f5c85b"/>
        <circle cx="85" cy="24" r="6" fill="rgba(255,255,255,0.6)"/>
        <circle cx="94" cy="14" r="8" fill="rgba(255,255,255,0.42)"/>
        <circle cx="34" cy="78" r="10" fill="#f5c85b" stroke="#2b1e10" stroke-width="3"/>
        <circle cx="62" cy="78" r="9" fill="#f5c85b" stroke="#2b1e10" stroke-width="3"/>
        <circle cx="86" cy="78" r="9" fill="#f5c85b" stroke="#2b1e10" stroke-width="3"/>
        <rect x="26" y="52" width="16" height="11" rx="2" fill="#ffe79e"/>
      </svg>`;
    case 'silent-keeb':
      return `<svg viewBox="0 0 120 100" width="108" height="90" aria-hidden="true">
        <ellipse cx="60" cy="86" rx="48" ry="8" fill="rgba(0,0,0,0.35)"/>
        <rect x="12" y="38" width="96" height="40" rx="8" fill="#1e2a3f" stroke="#f5c85b" stroke-width="3"/>
        <g fill="#f5ead6">
          <rect x="20" y="46" width="10" height="8" rx="2"/><rect x="33" y="46" width="10" height="8" rx="2"/>
          <rect x="46" y="46" width="10" height="8" rx="2"/><rect x="59" y="46" width="10" height="8" rx="2"/>
          <rect x="72" y="46" width="10" height="8" rx="2"/><rect x="85" y="46" width="15" height="8" rx="2" fill="#c6363c"/>
          <rect x="20" y="58" width="14" height="8" rx="2" fill="#7ae2b8"/><rect x="37" y="58" width="10" height="8" rx="2"/>
          <rect x="50" y="58" width="10" height="8" rx="2"/><rect x="63" y="58" width="10" height="8" rx="2"/>
          <rect x="76" y="58" width="24" height="8" rx="2" fill="#f5c85b"/>
        </g>
        <text x="60" y="27" text-anchor="middle" fill="#ffe285" font-size="13" font-weight="bold">SHHH... THOCK</text>
      </svg>`;
    case 'space-cat':
      return `<svg viewBox="0 0 120 100" width="108" height="90" aria-hidden="true">
        <ellipse cx="60" cy="88" rx="34" ry="8" fill="rgba(0,0,0,0.32)"/>
        <circle cx="60" cy="54" r="30" fill="#d9ecff" opacity="0.28" stroke="#9fd3ff" stroke-width="2.5"/>
        <polygon points="40,42 46,24 56,38" fill="#fff3de"/>
        <polygon points="80,42 74,24 64,38" fill="#fff3de"/>
        <circle cx="60" cy="54" r="22" fill="#fff3de"/>
        <path d="M48 52 Q52 48 56 52" stroke="#221b18" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <path d="M64 52 Q68 48 72 52" stroke="#221b18" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <circle cx="60" cy="58" r="2.5" fill="#ff7675"/>
        <text x="90" y="30" fill="#9cf1d0" font-size="14" font-weight="bold">Z</text>
        <text x="98" y="20" fill="#ffe285" font-size="11" font-weight="bold">z</text>
      </svg>`;
    case 'cocoa-mug':
      return `<svg viewBox="0 0 120 100" width="108" height="90" aria-hidden="true">
        <ellipse cx="58" cy="88" rx="32" ry="8" fill="rgba(0,0,0,0.32)"/>
        <path d="M84 44 Q102 44 102 58 Q102 72 84 72" stroke="#faf3e4" stroke-width="7" fill="none"/>
        <rect x="30" y="36" width="56" height="48" rx="10" fill="#c6363c" stroke="#f5c85b" stroke-width="2.5"/>
        <ellipse cx="58" cy="39" rx="26" ry="7" fill="#59321b"/>
        <rect x="42" y="31" width="10" height="8" rx="3" fill="#fff"/>
        <rect x="55" y="29" width="10" height="8" rx="3" fill="#fff"/>
        <rect x="67" y="32" width="9" height="7" rx="3" fill="#fff"/>
        <path d="M46 22 Q42 14 48 8" stroke="rgba(255,255,255,0.65)" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <path d="M64 20 Q60 12 66 6" stroke="rgba(255,255,255,0.65)" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      </svg>`;
    case 'sleep-medal':
      return `<svg viewBox="0 0 120 100" width="108" height="90" aria-hidden="true">
        <polygon points="36,8 56,42 42,46 22,12" fill="#c6363c"/>
        <polygon points="84,8 64,42 78,46 98,12" fill="#2b7a52"/>
        <circle cx="60" cy="60" r="28" fill="#f5c85b" stroke="#fff3c4" stroke-width="3"/>
        <circle cx="60" cy="60" r="21" fill="#d99b26"/>
        <polygon points="60,44 65,55 77,56 68,64 71,76 60,70 49,76 52,64 43,56 55,55" fill="#fff3c4"/>
      </svg>`;
  }
}
