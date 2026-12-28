import type {
  AttemptLog,
  GameFormat,
  LeakSummary,
  SavedSpot,
  UploadedSpotInput,
} from '../types/poker';

const KEYS = {
  ATTEMPTS: 'gto_trainer_attempts_v1',
  SAVED_SPOTS: 'gto_trainer_saved_v1',
  UPLOADED_SPOTS: 'gto_trainer_uploads_v1',
  STREAK: 'gto_trainer_streak_v1',
  DAILY: 'gto_trainer_daily_v1',
} as const;

export interface StreakState {
  current: number;
  best: number;
}

export interface DailyProgress {
  date: string; // YYYY-MM-DD
  completed: number;
  correct: number;
  goal: number;
}

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export function loadAttempts(): AttemptLog[] {
  return readJson<AttemptLog[]>(KEYS.ATTEMPTS, []);
}

export function saveAttempts(attempts: AttemptLog[]): void {
  // Keep latest 2000 attempts
  writeJson(KEYS.ATTEMPTS, attempts.slice(-2000));
}

export function loadSavedSpots(): SavedSpot[] {
  return readJson<SavedSpot[]>(KEYS.SAVED_SPOTS, []);
}

export function saveSavedSpots(spots: SavedSpot[]): void {
  writeJson(KEYS.SAVED_SPOTS, spots);
}

export function loadUploadedSpots(): UploadedSpotInput[] {
  const existing = readJson<UploadedSpotInput[] | null>(KEYS.UPLOADED_SPOTS, null);
  if (existing !== null) return existing;

  // Seed with the spec's sample uploaded spot so the Uploads tab is immediately testable
  const seed: UploadedSpotInput[] = [
    {
      id: 'spot_001',
      format: 'tournament',
      stackBb: 21,
      leakKey: 'vsIso:SB',
      leakTitle: 'SB Limp מול BB Iso',
      heroPos: 'SB',
      villainPos: 'BB',
      actionLine: 'Hero limps SB · BB raises to 3bb',
      hand: '8h4h',
      potBb: 4,
      continueRangePct: 29,
      options: [
        { key: '1', label: 'Fold', frequency: 0 },
        { key: '2', label: 'Call', frequency: 50 },
        { key: '3', label: '3-Bet 7.5bb', frequency: 50 },
        { key: '4', label: 'All-in 21bb', frequency: 0 },
      ],
    },
  ];
  writeJson(KEYS.UPLOADED_SPOTS, seed);
  return seed;
}

export function saveUploadedSpots(spots: UploadedSpotInput[]): void {
  writeJson(KEYS.UPLOADED_SPOTS, spots);
}

export function loadStreak(): StreakState {
  return readJson<StreakState>(KEYS.STREAK, { current: 0, best: 0 });
}

export function saveStreak(streak: StreakState): void {
  writeJson(KEYS.STREAK, streak);
}

export function loadDailyProgress(): DailyProgress {
  const today = getTodayKey();
  const stored = readJson<DailyProgress | null>(KEYS.DAILY, null);
  if (stored && stored.date === today) return stored;
  return { date: today, completed: 0, correct: 0, goal: 20 };
}

export function saveDailyProgress(progress: DailyProgress): void {
  writeJson(KEYS.DAILY, progress);
}

export function computeLeakRankings(
  attempts: AttemptLog[],
  format?: GameFormat
): LeakSummary[] {
  const filtered = format ? attempts.filter((a) => a.format === format) : attempts;
  const groups = new Map<string, AttemptLog[]>();

  for (const a of filtered) {
    const list = groups.get(a.leakKey) ?? [];
    list.push(a);
    groups.set(a.leakKey, list);
  }

  const summaries: LeakSummary[] = [];
  for (const [leakKey, list] of groups.entries()) {
    const total = list.length;
    const mistakes = list.filter((x) => !x.isCorrect).length;
    const errorRate = Math.round((mistakes / total) * 1000) / 10;
    const avgFrequencyGap =
      Math.round((list.reduce((acc, x) => acc + x.frequencyGap, 0) / total) * 10) / 10;
    const latest = list[list.length - 1];

    summaries.push({
      leakKey,
      leakTitle: latest.leakTitle,
      format: latest.format,
      attempts: total,
      mistakes,
      errorRate,
      avgFrequencyGap,
      lastSeen: latest.timestamp,
      sampleSpotId: latest.spotId,
    });
  }

  // Rank by error rate descending, then avgFrequencyGap descending, then sample size descending
  return summaries.sort((a, b) => {
    if (b.errorRate !== a.errorRate) return b.errorRate - a.errorRate;
    if (b.avgFrequencyGap !== a.avgFrequencyGap) return b.avgFrequencyGap - a.avgFrequencyGap;
    return b.attempts - a.attempts;
  });
}
