import type {
  ActionColorKey,
  ActionOption,
  ActiveDrillSpot,
  Card,
  GameFormat,
  GradeResult,
  RangeChart,
  SpotFilter,
  UploadedSpotInput,
} from '../types/poker';

export const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'] as const;
export const POSITIONS_8MAX = ['UTG', 'UTG+1', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'] as const;
export const POSITIONS_6MAX = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'] as const;

export const ACTION_HEX: Record<ActionColorKey, string> = {
  MAROON: '#8b1e2b',
  RED: '#d9383a',
  GREEN: '#2e8b57',
  BLUE: '#2e6cb8',
  BLACK: '#111622',
};

export function getMatrixHand(r: number, c: number): string {
  if (r === c) return RANKS[r] + RANKS[c];
  if (r < c) return RANKS[r] + RANKS[c] + 's';
  return RANKS[c] + RANKS[r] + 'o';
}

export function getCombos(hand: string): number {
  if (hand.length === 2) return 6;
  return hand.endsWith('s') ? 4 : 12;
}

export function sanitizeChart(chart: RangeChart): RangeChart {
  const allinAct = chart.actions.find((a) => a.toLowerCase().startsWith('allin'));
  if (!allinAct) return chart;

  const duplicateRaises = chart.actions.filter((a) => {
    if (!a.startsWith('Raise ')) return false;
    const size = parseFloat(a.replace('Raise ', '').replace(/bb/i, '').trim());
    return !Number.isNaN(size) && size >= chart.stack_bb;
  });

  if (duplicateRaises.length === 0) return chart;

  const actions = chart.actions.filter((a) => !duplicateRaises.includes(a));
  const action_colors = { ...chart.action_colors };
  const header_pcts = { ...chart.header_pcts };
  const hands: Record<string, Record<string, number>> = {};

  for (const dup of duplicateRaises) {
    delete action_colors[dup];
    const hp = header_pcts[dup] ?? 0;
    delete header_pcts[dup];
    header_pcts[allinAct] = Math.round(((header_pcts[allinAct] ?? 0) + hp) * 100) / 100;
  }

  for (const [hand, freqs] of Object.entries(chart.hands)) {
    const nextFreqs = { ...freqs };
    for (const dup of duplicateRaises) {
      if (dup in nextFreqs) {
        const val = nextFreqs[dup];
        delete nextFreqs[dup];
        nextFreqs[allinAct] = Math.min(1, Math.round(((nextFreqs[allinAct] ?? 0) + val) * 10000) / 10000);
      }
    }
    hands[hand] = nextFreqs;
  }

  return { ...chart, actions, action_colors, header_pcts, hands };
}

export function isRejamChart(chart: RangeChart): boolean {
  const hasAllin = chart.actions.some((a) => a.toLowerCase().includes('allin'));
  return hasAllin && chart.stack_bb <= 30;
}

export function isVsJamChart(chart: RangeChart): boolean {
  const titleLower = chart.title.toLowerCase();
  const isAllinTitle = titleLower.includes('all-in') || titleLower.includes('allin') || chart.id.includes('_allin');
  const onlyCallFold =
    chart.actions.length === 2 &&
    chart.actions.includes('Call') &&
    chart.actions.includes('Fold');
  return isAllinTitle || (onlyCallFold && (chart.scenario === 'VS_3BET' || chart.scenario === 'VS_4BET'));
}

export function getLeakKey(chart: RangeChart): string {
  if (chart.leakKey) return chart.leakKey;
  if (isRejamChart(chart) && chart.scenario === 'VS_RFI') {
    return `rejam:${chart.stack_bb}bb:${chart.hero_pos}`;
  }
  if (isVsJamChart(chart)) {
    return `vsJam:${chart.stack_bb}bb:${chart.hero_pos}`;
  }
  const map: Record<string, string> = {
    RFI: 'rfi',
    VS_RFI: 'vsRfi',
    VS_3BET: 'vs3bet',
    VS_4BET: 'vs4bet',
    VS_ISO: 'vsIso',
  };
  return `${map[chart.scenario] ?? chart.scenario.toLowerCase()}:${chart.hero_pos}`;
}

export function getLeakTitle(chart: RangeChart): string {
  if (chart.leakTitle) return chart.leakTitle;
  if (isRejamChart(chart) && chart.scenario === 'VS_RFI') {
    return `Rejam ב-${chart.stack_bb}bb מעמדת ${chart.hero_pos}`;
  }
  if (isVsJamChart(chart)) {
    return `תשלום מול דחיפה ב-${chart.stack_bb}bb (${chart.hero_pos})`;
  }
  switch (chart.scenario) {
    case 'RFI':
      return `פתיחה ראשונה (RFI) מעמדת ${chart.hero_pos}`;
    case 'VS_RFI':
      return `תגובה לפתיחה / 3-Bet מעמדת ${chart.hero_pos}`;
    case 'VS_3BET':
      return `הגנה מול 3-Bet מעמדת ${chart.hero_pos}`;
    case 'VS_4BET':
      return `הגנה מול 4-Bet מעמדת ${chart.hero_pos}`;
    case 'VS_ISO':
      return `תגובה ל-Iso Raise מעמדת ${chart.hero_pos}`;
    default:
      return chart.title;
  }
}

export function displayActionLabel(chart: RangeChart, rawAction: string): string {
  const lower = rawAction.toLowerCase();
  if (lower.startsWith('allin')) {
    const size = rawAction.slice(6).trim();
    if (chart.scenario === 'VS_RFI') return size ? `Rejam ${size}` : 'Rejam';
    if (chart.scenario === 'VS_3BET') return size ? `4-Bet Jam ${size}` : '4-Bet Jam';
    if (chart.scenario === 'RFI') return size ? `Open Jam ${size}` : 'Open Jam';
    return size ? `All-In ${size}` : 'All-In';
  }
  if (rawAction.startsWith('Raise ')) {
    const size = rawAction.slice(6).trim();
    if (chart.scenario === 'VS_RFI' || chart.scenario === 'VS_ISO') return `3-Bet ${size}`;
    if (chart.scenario === 'VS_3BET') return `4-Bet ${size}`;
    return `Raise ${size}`;
  }
  return rawAction;
}

export function getContinueRangePct(chart: RangeChart): number {
  if (typeof chart.continueRangePct === 'number') return chart.continueRangePct;
  const foldPct = chart.header_pcts?.['Fold'];
  if (typeof foldPct === 'number') {
    return Math.max(0, Math.round((100 - foldPct) * 10) / 10);
  }
  return 0;
}

export function getActionLine(chart: RangeChart): string {
  if (chart.actionLine) return chart.actionLine;
  const v = chart.villain_pos ?? 'Villain';
  const h = chart.hero_pos;
  const openSize = chart.stack_bb <= 20 ? '2bb' : '2.3bb';
  const threeBetSize = chart.stack_bb <= 20 ? '6bb' : chart.stack_bb <= 30 ? '6.5bb' : '7.5bb';
  const fourBetSize = chart.stack_bb <= 30 ? `${chart.stack_bb}bb` : '19.5bb';

  if (isVsJamChart(chart)) {
    if (chart.scenario === 'VS_4BET') {
      return `${v} פתח · טירבטת מ-${h} · ${v} דחף 4-Bet אול-אין · ערימה אפקטיבית ${chart.stack_bb}bb`;
    }
    return `פתחת מ-${h} ל-${openSize} · ${v} דחף אול-אין (${chart.stack_bb}bb) · ערימה אפקטיבית ${chart.stack_bb}bb`;
  }

  switch (chart.scenario) {
    case 'RFI':
      return `כולם קיפלו אליך בעמדת ${h} · ערימה אפקטיבית ${chart.stack_bb}bb`;
    case 'VS_RFI':
      return `${v} פתח ל-${openSize} · תורך בעמדת ${h} · ערימה אפקטיבית ${chart.stack_bb}bb`;
    case 'VS_3BET':
      return `פתחת מ-${h} ל-${openSize} · ${v} טירבט ל-${threeBetSize} · ערימה אפקטיבית ${chart.stack_bb}bb`;
    case 'VS_4BET':
      return `${v} פתח · טירבטת מ-${h} · ${v} עשה 4-Bet ל-${fourBetSize} · ערימה אפקטיבית ${chart.stack_bb}bb`;
    case 'VS_ISO':
      return `עשית לימפ מ-${h} · ${v} עשה Iso-Raise ל-3bb · ערימה אפקטיבית ${chart.stack_bb}bb`;
    default:
      return `${chart.title} · ערימה אפקטיבית ${chart.stack_bb}bb`;
  }
}

export function estimatePotBb(chart: RangeChart): number {
  if (typeof chart.potBb === 'number') return chart.potBb;
  const ante = chart.format === 'cash' ? 0 : 1.0; // 8-max BB ante
  if (isVsJamChart(chart)) {
    return Math.round((1.5 + ante + 2.2 + chart.stack_bb) * 10) / 10;
  }
  switch (chart.scenario) {
    case 'RFI':
      return Math.round((1.5 + ante) * 10) / 10;
    case 'VS_RFI':
      return Math.round((1.5 + ante + (chart.stack_bb <= 20 ? 2.0 : 2.3)) * 10) / 10;
    case 'VS_3BET':
      return Math.round((1.5 + ante + 2.3 + (chart.stack_bb <= 30 ? 6.5 : 7.5)) * 10) / 10;
    case 'VS_4BET':
      return Math.round((1.5 + ante + 7.5 + 19.5) * 10) / 10;
    default:
      return 4.5;
  }
}

export function filterCharts(charts: RangeChart[], filter: SpotFilter): RangeChart[] {
  return charts.filter((c) => {
    if (filter.leakKey && getLeakKey(c) !== filter.leakKey) return false;
    if (filter.stackBb !== 'all' && c.stack_bb !== filter.stackBb) return false;
    if (filter.heroPos !== 'all' && c.hero_pos !== filter.heroPos) return false;

    switch (filter.preset) {
      case 'rejam':
        return isRejamChart(c);
      case 'vs_jam':
        return isVsJamChart(c);
      case 'rfi':
        return c.scenario === 'RFI';
      case 'vs_rfi_3bet':
        return c.scenario === 'VS_RFI';
      case 'vs_3bet_defend':
        return c.scenario === 'VS_3BET';
      case 'vs_4bet':
        return c.scenario === 'VS_4BET';
      case 'all':
      default:
        return true;
    }
  });
}

const SUIT_MAP: Record<string, Card['suit']> = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
  '♠': '♠',
  '♥': '♥',
  '♦': '♦',
  '♣': '♣',
};

export function parseSpecificCards(handStr: string): { canonical: string; cards: [Card, Card] } | null {
  const clean = handStr.trim();
  if (clean.length === 4) {
    const r1 = clean[0].toUpperCase();
    const s1 = SUIT_MAP[clean[1].toLowerCase()];
    const r2 = clean[2].toUpperCase();
    const s2 = SUIT_MAP[clean[3].toLowerCase()];
    if (s1 && s2 && RANKS.includes(r1 as (typeof RANKS)[number]) && RANKS.includes(r2 as (typeof RANKS)[number])) {
      const i1 = RANKS.indexOf(r1 as (typeof RANKS)[number]);
      const i2 = RANKS.indexOf(r2 as (typeof RANKS)[number]);
      const high = i1 <= i2 ? r1 : r2;
      const low = i1 <= i2 ? r2 : r1;
      const canonical = high === low ? `${high}${low}` : `${high}${low}${s1 === s2 ? 's' : 'o'}`;
      return {
        canonical,
        cards: [
          { rank: r1, suit: s1 },
          { rank: r2, suit: s2 },
        ],
      };
    }
  }
  return null;
}

export function dealCardsForCanonical(hand: string): [Card, Card] {
  const suits: Card['suit'][] = ['♠', '♥', '♦', '♣'];
  const r1 = hand[0];
  const r2 = hand[1];
  if (hand.endsWith('s')) {
    const s = suits[Math.floor(Math.random() * 4)];
    return [
      { rank: r1, suit: s },
      { rank: r2, suit: s },
    ];
  }
  const idx1 = Math.floor(Math.random() * 4);
  const idx2 = (idx1 + 1 + Math.floor(Math.random() * 3)) % 4;
  return [
    { rank: r1, suit: suits[idx1] },
    { rank: r2, suit: suits[idx2] },
  ];
}

export function buildDrillSpot(chart: RangeChart, format: GameFormat, forcedHand?: string): ActiveDrillSpot {
  let canonical = forcedHand ?? '';
  let cards: [Card, Card];

  if (chart.fixedHand) {
    const parsed = parseSpecificCards(chart.fixedHand);
    if (parsed) {
      canonical = parsed.canonical;
      cards = parsed.cards;
    } else {
      canonical = chart.fixedHand;
      cards = dealCardsForCanonical(canonical);
    }
  } else if (canonical && chart.hands[canonical]) {
    cards = dealCardsForCanonical(canonical);
  } else {
    // Smart edge-of-range hand selection:
    // Avoid trivial deep-trash folds (e.g. 83o vs UTG+1) and focus on mixed hands,
    // playable hands, and close borderline folds adjacent to the continue range on the 13x13 grid.
    const posMap = new Map<string, { r: number; c: number }>();
    const nonFoldCoords: Array<{ r: number; c: number }> = [];

    for (let r = 0; r < 13; r++) {
      for (let c = 0; c < 13; c++) {
        const h = getMatrixHand(r, c);
        posMap.set(h, { r, c });
        const f = chart.hands[h];
        if (f) {
          const foldFreq = f['Fold'] ?? 0;
          if (foldFreq < 0.99) {
            nonFoldCoords.push({ r, c });
          }
        }
      }
    }

    const keys = Object.keys(chart.hands);
    const weights = keys.map((h) => {
      const freqs = chart.hands[h];
      const activeFreqs = Object.entries(freqs).filter(([, v]) => v > 0.01);
      const actCount = activeFreqs.length;
      const combos = getCombos(h);
      const isPureFold = actCount === 1 && activeFreqs[0][0] === 'Fold';

      if (actCount > 1) {
        // Mixed / borderline strategy hands — highest training value
        return 4.2 * combos;
      }

      if (!isPureFold) {
        // Pure non-fold: check if it's on the boundary of a different action or deep nut (like AA)
        const coord = posMap.get(h);
        if (coord) {
          const mainAct = activeFreqs[0]?.[0];
          let hasDifferentNeighbor = false;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              const nr = coord.r + dr;
              const nc = coord.c + dc;
              if (nr < 0 || nr >= 13 || nc < 0 || nc >= 13) continue;
              const nh = getMatrixHand(nr, nc);
              const nf = chart.hands[nh];
              if (!nf || (nf[mainAct] ?? 0) < 0.99) {
                hasDifferentNeighbor = true;
                break;
              }
            }
            if (hasDifferentNeighbor) break;
          }
          return (hasDifferentNeighbor ? 2.4 : 0.45) * combos;
        }
        return 1.5 * combos;
      }

      // Pure Fold: only deal if it is right on the border (Chebyshev distance === 1) of a playable hand
      if (nonFoldCoords.length === 0) return combos;
      const coord = posMap.get(h);
      if (!coord) return 0;

      let minDist = 99;
      for (const nf of nonFoldCoords) {
        const d = Math.max(Math.abs(coord.r - nf.r), Math.abs(coord.c - nf.c));
        if (d < minDist) {
          minDist = d;
          if (minDist === 1) break;
        }
      }

      if (minDist === 1) return 1.6 * combos; // Close fold right outside the range!
      return 0; // Never deal obvious trash like 83o / 72o far from the continue range
    });

    const total = weights.reduce((a, b) => a + b, 0);
    if (total <= 0) {
      canonical = keys[Math.floor(Math.random() * keys.length)];
    } else {
      let r = Math.random() * total;
      canonical = keys[keys.length - 1];
      for (let i = 0; i < keys.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          canonical = keys[i];
          break;
        }
      }
    }
    cards = dealCardsForCanonical(canonical);
  }

  const freqs = chart.hands[canonical] ?? {};
  const activeCount = Object.values(freqs).filter((v) => v > 0).length;

  let difficultyTag = 'רגיל · החלטת טווח';
  if (isRejamChart(chart)) {
    difficultyTag = activeCount > 1 ? 'שורט סטאק · מיקס Rejam' : 'שורט סטאק · דחיפה / קיפול';
  } else if (isVsJamChart(chart)) {
    difficultyTag = 'שורט סטאק · תשלום מול דחיפה';
  } else if (activeCount >= 3) {
    difficultyTag = 'מתקדם · מיקס תלת-כיווני';
  } else if (activeCount === 2) {
    difficultyTag = 'רגיל · מיקסים גבוליים';
  } else {
    difficultyTag = 'בסיסי · החלטה טהורה';
  }

  const options: ActionOption[] = chart.actions.map((rawAction, idx) => ({
    key: String(idx + 1),
    rawAction,
    label: displayActionLabel(chart, rawAction),
    color: chart.action_colors[rawAction] ?? 'BLUE',
    frequency: Math.round((freqs[rawAction] ?? 0) * 100),
  }));

  return {
    chart,
    spotId: chart.id,
    format: chart.format ?? format,
    stackBb: chart.stack_bb,
    scenario: chart.scenario,
    leakKey: getLeakKey(chart),
    leakTitle: getLeakTitle(chart),
    heroPos: chart.hero_pos,
    villainPos: chart.villain_pos,
    actionLine: getActionLine(chart),
    hand: canonical,
    cards,
    potBb: estimatePotBb(chart),
    continueRangePct: getContinueRangePct(chart),
    difficultyTag,
    options,
    rngRoll: Math.floor(Math.random() * 100),
  };
}

export function gradeDrillAction(
  spot: ActiveDrillSpot,
  chosenRawAction: string,
  options: { rngMode: boolean; mixThresholdPct?: number }
): GradeResult {
  const threshold = options.mixThresholdPct ?? 15;
  const chosenOpt = spot.options.find((o) => o.rawAction === chosenRawAction) ?? spot.options[0];
  let bestOpt = spot.options[0];
  for (const o of spot.options) {
    if (o.frequency > bestOpt.frequency) bestOpt = o;
  }

  if (options.rngMode) {
    let cum = 0;
    let rngTarget = bestOpt;
    for (const o of spot.options) {
      cum += o.frequency;
      if (spot.rngRoll < cum && o.frequency > 0) {
        rngTarget = o;
        break;
      }
    }
    const ok = chosenOpt.rawAction === rngTarget.rawAction;
    return {
      isCorrect: ok,
      status: ok ? 'exact' : 'mistake',
      chosenAction: chosenOpt.rawAction,
      chosenLabel: chosenOpt.label,
      chosenFrequency: chosenOpt.frequency,
      bestAction: rngTarget.rawAction,
      bestLabel: rngTarget.label,
      bestFrequency: rngTarget.frequency,
      frequencyGap: ok ? 0 : Math.max(0, rngTarget.frequency - chosenOpt.frequency),
    };
  }

  const gap = Math.max(0, bestOpt.frequency - chosenOpt.frequency);
  if (chosenOpt.rawAction === bestOpt.rawAction || chosenOpt.frequency >= 50) {
    return {
      isCorrect: true,
      status: 'exact',
      chosenAction: chosenOpt.rawAction,
      chosenLabel: chosenOpt.label,
      chosenFrequency: chosenOpt.frequency,
      bestAction: bestOpt.rawAction,
      bestLabel: bestOpt.label,
      bestFrequency: bestOpt.frequency,
      frequencyGap: gap,
    };
  }
  if (chosenOpt.frequency >= threshold) {
    return {
      isCorrect: true,
      status: 'mixed',
      chosenAction: chosenOpt.rawAction,
      chosenLabel: chosenOpt.label,
      chosenFrequency: chosenOpt.frequency,
      bestAction: bestOpt.rawAction,
      bestLabel: bestOpt.label,
      bestFrequency: bestOpt.frequency,
      frequencyGap: gap,
    };
  }
  if (chosenOpt.frequency > 0) {
    return {
      isCorrect: false,
      status: 'inaccuracy',
      chosenAction: chosenOpt.rawAction,
      chosenLabel: chosenOpt.label,
      chosenFrequency: chosenOpt.frequency,
      bestAction: bestOpt.rawAction,
      bestLabel: bestOpt.label,
      bestFrequency: bestOpt.frequency,
      frequencyGap: gap,
    };
  }
  return {
    isCorrect: false,
    status: 'mistake',
    chosenAction: chosenOpt.rawAction,
    chosenLabel: chosenOpt.label,
    chosenFrequency: 0,
    bestAction: bestOpt.rawAction,
    bestLabel: bestOpt.label,
    bestFrequency: bestOpt.frequency,
    frequencyGap: bestOpt.frequency,
  };
}

export function uploadedSpotToChart(input: UploadedSpotInput): RangeChart {
  const parsed = parseSpecificCards(input.hand);
  const canonical = parsed ? parsed.canonical : input.hand;

  const actions = input.options.map((o) => o.label);
  const action_colors: Record<string, ActionColorKey> = {};
  const header_pcts: Record<string, number> = {};
  const handFreqs: Record<string, number> = {};

  for (const o of input.options) {
    const low = o.label.toLowerCase();
    if (low.includes('all-in') || low.includes('allin') || low.includes('jam')) {
      action_colors[o.label] = 'MAROON';
    } else if (low.includes('raise') || low.includes('bet')) {
      action_colors[o.label] = 'RED';
    } else if (low.includes('call')) {
      action_colors[o.label] = 'GREEN';
    } else {
      action_colors[o.label] = 'BLUE';
    }
    header_pcts[o.label] = o.frequency;
    if (o.frequency > 0) {
      handFreqs[o.label] = o.frequency / 100;
    }
  }

  return {
    id: input.id || `upload_${Date.now()}`,
    format: input.format,
    stack_bb: input.stackBb,
    scenario: input.leakKey.toLowerCase().includes('iso') ? 'VS_ISO' : 'VS_RFI',
    hero_pos: input.heroPos,
    villain_pos: input.villainPos,
    title: input.leakTitle,
    leakKey: input.leakKey,
    leakTitle: input.leakTitle,
    actionLine: input.actionLine,
    potBb: input.potBb,
    continueRangePct: input.continueRangePct,
    fixedHand: input.hand,
    actions,
    action_colors,
    header_pcts,
    hands: { [canonical]: handFreqs },
  };
}
