import { SANTA_LEVEL_REWARDS, xpForLevel, type GiftItemDef, type PlayerProgress } from '../shared/types';

const STORAGE_PREFIX = 'harfcraft_progress_v1_';

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function yesterdayIso(): string {
  const d = new Date(Date.now() - 86_400_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function keyForUser(username: string): string {
  return `${STORAGE_PREFIX}${(username || 'guest').trim().toLowerCase()}`;
}

export function loadProgress(username: string): PlayerProgress {
  try {
    const raw = localStorage.getItem(keyForUser(username));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
      if (parsed && typeof parsed.level === 'number' && typeof parsed.xp === 'number') {
        return {
          level: Math.max(1, Math.floor(parsed.level)),
          xp: Math.max(0, Math.floor(parsed.xp)),
          streakDays: Math.max(1, Math.floor(parsed.streakDays ?? 1)),
          lastPlayDate: typeof parsed.lastPlayDate === 'string' ? parsed.lastPlayDate : '',
          dailyXpEarned: Math.max(0, Math.floor(parsed.dailyXpEarned ?? 0)),
          unlockedRewardIds: Array.isArray(parsed.unlockedRewardIds) ? parsed.unlockedRewardIds : [],
        };
      }
    }
  } catch {
    // Ignore storage read issues
  }
  return {
    level: 1,
    xp: 0,
    streakDays: 1,
    lastPlayDate: '',
    dailyXpEarned: 0,
    unlockedRewardIds: [],
  };
}

export function saveProgress(username: string, progress: PlayerProgress): void {
  try {
    localStorage.setItem(keyForUser(username), JSON.stringify(progress));
  } catch {
    // Ignore storage quota issues
  }
}

export interface XpGainResult {
  progress: PlayerProgress;
  leveledUp: boolean;
  newLevel: number;
  dailyBonusApplied: number;
  unlockedRewards: GiftItemDef[];
}

/**
 * Adds XP on the hard daily progression curve.
 * Automatically grants a daily login bonus (+150 XP + streak * 25 XP) on the first play of each day.
 * On level-up, unlocks ALL 10 special Santa rewards!
 */
export function addPlayerXp(username: string, rawAmount: number): XpGainResult {
  const prev = loadProgress(username);
  const today = todayIso();
  let dailyBonusApplied = 0;

  let streakDays = prev.streakDays;
  let dailyXpEarned = prev.dailyXpEarned;

  if (prev.lastPlayDate !== today) {
    streakDays = prev.lastPlayDate === yesterdayIso() ? prev.streakDays + 1 : 1;
    dailyBonusApplied = 150 + Math.min(streakDays, 14) * 25;
    dailyXpEarned = 0;
  }

  let level = prev.level;
  let xp = prev.xp + Math.max(0, Math.floor(rawAmount)) + dailyBonusApplied;
  dailyXpEarned += Math.max(0, Math.floor(rawAmount)) + dailyBonusApplied;

  let leveledUp = false;
  while (xp >= xpForLevel(level)) {
    xp -= xpForLevel(level);
    level += 1;
    leveledUp = true;
  }

  const unlockedSet = new Set(prev.unlockedRewardIds);
  const unlockedRewards: GiftItemDef[] = [];
  if (leveledUp) {
    for (const r of SANTA_LEVEL_REWARDS) {
      unlockedSet.add(r.id);
      unlockedRewards.push(r);
    }
  }

  const next: PlayerProgress = {
    level,
    xp,
    streakDays,
    lastPlayDate: today,
    dailyXpEarned,
    unlockedRewardIds: Array.from(unlockedSet),
  };
  saveProgress(username, next);
  return {
    progress: next,
    leveledUp,
    newLevel: level,
    dailyBonusApplied,
    unlockedRewards,
  };
}

export function getUnlockedRewardItems(progress: PlayerProgress): GiftItemDef[] {
  const set = new Set(progress.unlockedRewardIds);
  return SANTA_LEVEL_REWARDS.filter((r) => set.has(r.id));
}
