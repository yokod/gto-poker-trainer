export type GameFormat = 'tournament' | 'cash';

export type NavTab = 'home' | 'drill' | 'analyze' | 'results' | 'leaks';

export type DrillMode = 'leaks' | 'daily' | 'uploads' | 'random';

export type ScenarioType = 'RFI' | 'VS_RFI' | 'VS_3BET' | 'VS_4BET' | 'VS_ISO';

export type ActionColorKey = 'MAROON' | 'RED' | 'GREEN' | 'BLUE' | 'BLACK';

export type SpotPreset =
  | 'all'
  | 'rejam'
  | 'vs_jam'
  | 'rfi'
  | 'vs_rfi_3bet'
  | 'vs_3bet_defend'
  | 'vs_4bet';

export interface RangeChart {
  id: string;
  format?: GameFormat;
  stack_bb: number;
  scenario: ScenarioType;
  hero_pos: string;
  villain_pos: string | null;
  title: string;
  actions: string[];
  action_colors: Record<string, ActionColorKey>;
  header_pcts: Record<string, number>;
  hands: Record<string, Record<string, number>>;
  // Optional metadata for Cash or custom uploaded spots
  leakKey?: string;
  leakTitle?: string;
  actionLine?: string;
  potBb?: number;
  continueRangePct?: number;
  fixedHand?: string; // e.g., "8h4h" for uploaded single-hand spots
}

export interface Card {
  rank: string;
  suit: '♠' | '♥' | '♦' | '♣';
}

export interface ActionOption {
  key: string; // "1".."4"
  rawAction: string;
  label: string;
  color: ActionColorKey;
  frequency: number; // 0..100
}

export interface ActiveDrillSpot {
  chart: RangeChart;
  spotId: string;
  format: GameFormat;
  stackBb: number;
  scenario: ScenarioType;
  leakKey: string;
  leakTitle: string;
  heroPos: string;
  villainPos: string | null;
  actionLine: string;
  hand: string; // canonical e.g. "AJs" or "84s"
  cards: [Card, Card];
  potBb: number;
  continueRangePct: number;
  difficultyTag: string;
  options: ActionOption[];
  rngRoll: number;
}

export type GradeStatus = 'exact' | 'mixed' | 'inaccuracy' | 'mistake';

export interface GradeResult {
  isCorrect: boolean;
  status: GradeStatus;
  chosenAction: string;
  chosenLabel: string;
  chosenFrequency: number; // 0..100
  bestAction: string;
  bestLabel: string;
  bestFrequency: number; // 0..100
  frequencyGap: number; // 0..100
}

export interface AttemptLog {
  id: string;
  spotId: string;
  leakKey: string;
  leakTitle: string;
  format: GameFormat;
  stackBb: number;
  scenario: ScenarioType;
  heroPos: string;
  villainPos: string | null;
  hand: string;
  chosenAction: string;
  bestAction: string;
  isCorrect: boolean;
  status: GradeStatus;
  gtoFrequency: number; // 0..100
  bestFrequency: number; // 0..100
  frequencyGap: number; // 0..100
  timestamp: number;
}

export interface LeakSummary {
  leakKey: string;
  leakTitle: string;
  format: GameFormat;
  attempts: number;
  mistakes: number;
  errorRate: number; // 0..100
  avgFrequencyGap: number; // 0..100
  lastSeen: number;
  sampleSpotId: string;
}

export interface SavedSpot {
  key: string; // `${spotId}:${hand}`
  spotId: string;
  format: GameFormat;
  leakKey: string;
  leakTitle: string;
  title: string;
  stackBb: number;
  heroPos: string;
  villainPos: string | null;
  hand: string;
  savedAt: number;
}

export interface SpotFilter {
  preset: SpotPreset;
  stackBb: number | 'all';
  heroPos: string | 'all';
  leakKey: string | null;
}

/** Matches Section 5 Mock Spot JSON schema for user uploads */
export interface UploadedSpotInput {
  id: string;
  format: GameFormat;
  stackBb: number;
  leakKey: string;
  leakTitle: string;
  heroPos: string;
  villainPos: string | null;
  actionLine: string;
  hand: string; // e.g. "8h4h" or "AQo"
  potBb: number;
  continueRangePct?: number;
  options: Array<{
    key: string;
    label: string;
    frequency: number; // 0..100
  }>;
}
