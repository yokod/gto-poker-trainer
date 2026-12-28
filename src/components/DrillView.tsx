import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Grid2x2,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import {
  ACTION_HEX,
  POSITIONS_6MAX,
  POSITIONS_8MAX,
  buildDrillSpot,
  filterCharts,
  getLeakKey,
  getLeakTitle,
  gradeDrillAction,
  uploadedSpotToChart,
} from '../engine/spotEngine';
import type { DailyProgress, StreakState } from '../engine/storage';
import type {
  ActiveDrillSpot,
  AttemptLog,
  DrillMode,
  GameFormat,
  GradeResult,
  LeakSummary,
  RangeChart,
  SavedSpot,
  SpotFilter,
  SpotPreset,
  UploadedSpotInput,
} from '../types/poker';
import { PokerTable } from './PokerTable';
import { RangeMatrix } from './RangeMatrix';

interface DrillViewProps {
  format: GameFormat;
  charts: RangeChart[];
  uploadedSpots: UploadedSpotInput[];
  leaks: LeakSummary[];
  savedSpots: SavedSpot[];
  streak: StreakState;
  daily: DailyProgress;
  initialLeakKey: string | null;
  initialSpotId: string | null;
  initialHand: string | null;
  onClearInitialTarget: () => void;
  onRecordAttempt: (attempt: AttemptLog) => void;
  onToggleBookmark: (spot: ActiveDrillSpot) => void;
  onAddUploadedSpot: (spot: UploadedSpotInput) => void;
}

const PRESET_OPTIONS: Array<{ value: SpotPreset; label: string }> = [
  { value: 'all', label: 'כל המצבים' },
  { value: 'rejam', label: 'דחיפות / Rejam (≤30bb)' },
  { value: 'vs_jam', label: 'תשלום מול דחיפה' },
  { value: 'rfi', label: 'פתיחות (RFI)' },
  { value: 'vs_rfi_3bet', label: 'מתי לעשות 3-Bet' },
  { value: 'vs_3bet_defend', label: 'הגנה מול 3-Bet' },
  { value: 'vs_4bet', label: 'מול 4-Bet' },
];

const MODE_TABS: Array<{ id: DrillMode; label: string }> = [
  { id: 'leaks', label: 'ליקים' },
  { id: 'daily', label: 'אימון יומי' },
  { id: 'uploads', label: 'העלאות' },
  { id: 'random', label: 'אקראי' },
];

const SAMPLE_UPLOAD_JSON = `{
  "id": "spot_custom_01",
  "format": "tournament",
  "stackBb": 21,
  "leakKey": "vsIso:SB",
  "leakTitle": "SB Limp מול BB Iso",
  "heroPos": "SB",
  "villainPos": "BB",
  "actionLine": "Hero limps SB · BB raises to 3bb",
  "hand": "8h4h",
  "potBb": 4,
  "continueRangePct": 29,
  "options": [
    { "key": "1", "label": "Fold", "frequency": 0 },
    { "key": "2", "label": "Call", "frequency": 50 },
    { "key": "3", "label": "3-Bet 7.5bb", "frequency": 50 },
    { "key": "4", "label": "All-in 21bb", "frequency": 0 }
  ]
}`;

export const DrillView: React.FC<DrillViewProps> = ({
  format,
  charts,
  uploadedSpots,
  leaks,
  savedSpots,
  streak,
  daily,
  initialLeakKey,
  initialSpotId,
  initialHand,
  onClearInitialTarget,
  onRecordAttempt,
  onToggleBookmark,
  onAddUploadedSpot,
}) => {
  const [mode, setMode] = useState<DrillMode>(initialLeakKey ? 'leaks' : 'daily');
  const [filter, setFilter] = useState<SpotFilter>({
    preset: 'all',
    stackBb: 'all',
    heroPos: 'all',
    leakKey: initialLeakKey,
  });

  const [rngMode, setRngMode] = useState(false);
  const [showRangeTable, setShowRangeTable] = useState(false);
  const [sessionStats, setSessionStats] = useState({ correct: 0, total: 0 });
  const [activeSpot, setActiveSpot] = useState<ActiveDrillSpot | null>(null);
  const [grade, setGrade] = useState<GradeResult | null>(null);

  const [showUploadBox, setShowUploadBox] = useState(false);
  const [uploadText, setUploadText] = useState(SAMPLE_UPLOAD_JSON);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (initialLeakKey) {
      setMode('leaks');
      setFilter({ preset: 'all', stackBb: 'all', heroPos: 'all', leakKey: initialLeakKey });
      onClearInitialTarget();
    }
  }, [initialLeakKey, onClearInitialTarget]);

  const availableStacks = useMemo(
    () => Array.from(new Set(charts.map((c) => c.stack_bb))).sort((a, b) => a - b),
    [charts]
  );

  const availablePositions = useMemo(
    () => (format === 'cash' ? [...POSITIONS_6MAX] : [...POSITIONS_8MAX]),
    [format]
  );

  const availableLeakKeys = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of charts) {
      const k = getLeakKey(c);
      if (!map.has(k)) map.set(k, getLeakTitle(c));
    }
    return Array.from(map.entries()).map(([key, title]) => ({ key, title }));
  }, [charts]);

  const uploadedCharts = useMemo(
    () => uploadedSpots.filter((s) => s.format === format).map(uploadedSpotToChart),
    [uploadedSpots, format]
  );

  const activePool = useMemo(() => {
    if (mode === 'uploads') {
      return uploadedCharts.length > 0 ? uploadedCharts : uploadedSpots.map(uploadedSpotToChart);
    }

    if (mode === 'leaks') {
      if (filter.leakKey) {
        const exact = charts.filter((c) => getLeakKey(c) === filter.leakKey);
        if (exact.length > 0) return exact;
      }
      if (leaks.length > 0) {
        const topKeys = new Set(leaks.slice(0, 3).map((l) => l.leakKey));
        const matched = charts.filter((c) => topKeys.has(getLeakKey(c)));
        if (matched.length > 0) return matched;
      }
    }

    return filterCharts(charts, {
      ...filter,
      leakKey: mode === 'leaks' ? filter.leakKey : null,
    });
  }, [mode, charts, uploadedCharts, uploadedSpots, leaks, filter]);

  const dealNext = useCallback(
    (forcedChart?: RangeChart, forcedHand?: string) => {
      const pool = forcedChart ? [forcedChart] : activePool.length > 0 ? activePool : charts;
      if (pool.length === 0) {
        setActiveSpot(null);
        return;
      }
      const picked = forcedChart ?? pool[Math.floor(Math.random() * pool.length)];
      const next = buildDrillSpot(picked, format, forcedHand);
      setActiveSpot(next);
      setGrade(null);
      setShowRangeTable(false);
    },
    [activePool, charts, format]
  );

  useEffect(() => {
    if (initialSpotId) {
      const found =
        charts.find((c) => c.id === initialSpotId) ??
        uploadedSpots.map(uploadedSpotToChart).find((c) => c.id === initialSpotId);
      if (found) {
        dealNext(found, initialHand ?? undefined);
        onClearInitialTarget();
        return;
      }
    }
    dealNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [format, mode, filter.preset, filter.stackBb, filter.heroPos, filter.leakKey, charts.length, initialSpotId]);

  const handleAction = useCallback(
    (rawAction: string) => {
      if (!activeSpot || grade) return;
      const result = gradeDrillAction(activeSpot, rawAction, { rngMode, mixThresholdPct: 15 });
      setGrade(result);
      setSessionStats((prev) => ({
        correct: prev.correct + (result.isCorrect ? 1 : 0),
        total: prev.total + 1,
      }));
      onRecordAttempt({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        spotId: activeSpot.spotId,
        leakKey: activeSpot.leakKey,
        leakTitle: activeSpot.leakTitle,
        format: activeSpot.format,
        stackBb: activeSpot.stackBb,
        scenario: activeSpot.scenario,
        heroPos: activeSpot.heroPos,
        villainPos: activeSpot.villainPos,
        hand: activeSpot.hand,
        chosenAction: result.chosenLabel,
        bestAction: result.bestLabel,
        isCorrect: result.isCorrect,
        status: result.status,
        gtoFrequency: result.chosenFrequency,
        bestFrequency: result.bestFrequency,
        frequencyGap: result.frequencyGap,
        timestamp: Date.now(),
      });
    },
    [activeSpot, grade, rngMode, onRecordAttempt]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!activeSpot) return;

      if (!grade && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const opt = activeSpot.options[idx];
        if (opt) {
          e.preventDefault();
          handleAction(opt.rawAction);
        }
      } else if (grade && (e.key === ' ' || e.key === 'Enter' || e.key.toLowerCase() === 'n')) {
        e.preventDefault();
        dealNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSpot, grade, handleAction, dealNext]);

  const isBookmarked = useMemo(() => {
    if (!activeSpot) return false;
    return savedSpots.some((s) => s.key === `${activeSpot.spotId}:${activeSpot.hand}`);
  }, [activeSpot, savedSpots]);

  const sessionAccuracy = sessionStats.total
    ? Math.round((sessionStats.correct / sessionStats.total) * 100)
    : 0;
  const dailyCapped = Math.min(daily.completed, daily.goal);

  const handleImportJson = () => {
    try {
      const parsed = JSON.parse(uploadText);
      const items: UploadedSpotInput[] = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item.hand || !Array.isArray(item.options) || item.options.length === 0) {
          throw new Error('חסרים שדות חובה (hand / options)');
        }
        onAddUploadedSpot({
          ...item,
          id: item.id || `upload_${Date.now()}`,
          format: item.format === 'cash' ? 'cash' : 'tournament',
        });
      }
      setUploadError(null);
      setShowUploadBox(false);
      setMode('uploads');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'שגיאה בפענוח ה-JSON');
    }
  };

  return (
    <div className={`max-w-5xl mx-auto space-y-3 sm:space-y-4 ${grade ? 'pb-24 md:pb-0' : ''}`}>
      {/* Single Clean Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Mode Switcher */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0e1522] border border-slate-800/80">
          {MODE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMode(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                mode === t.id
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Compact Dropdown Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="בחר מצב"
            value={filter.preset}
            onChange={(e) => {
              setFilter((f) => ({ ...f, preset: e.target.value as SpotPreset, leakKey: null }));
              if (mode === 'uploads' || mode === 'leaks') setMode('random');
            }}
            className="bg-[#0e1522] border border-slate-800 hover:border-slate-700 text-slate-100 text-xs font-medium rounded-xl px-3 py-2 outline-none focus:border-sky-500 cursor-pointer"
          >
            {PRESET_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="עומק ערימה"
            value={filter.stackBb === 'all' ? 'all' : String(filter.stackBb)}
            onChange={(e) => {
              const val = e.target.value === 'all' ? 'all' : Number(e.target.value);
              setFilter((f) => ({ ...f, stackBb: val, leakKey: null }));
              if (mode === 'uploads') setMode('random');
            }}
            className="bg-[#0e1522] border border-slate-800 hover:border-slate-700 text-slate-100 text-xs font-medium rounded-xl px-3 py-2 outline-none focus:border-sky-500 cursor-pointer"
          >
            <option value="all">ערימה: הכל</option>
            {availableStacks.map((st) => (
              <option key={st} value={st}>
                {st}bb
              </option>
            ))}
          </select>

          <select
            aria-label="עמדה"
            value={filter.heroPos}
            onChange={(e) => {
              setFilter((f) => ({ ...f, heroPos: e.target.value, leakKey: null }));
              if (mode === 'uploads') setMode('random');
            }}
            className="bg-[#0e1522] border border-slate-800 hover:border-slate-700 text-slate-100 text-xs font-medium rounded-xl px-3 py-2 outline-none focus:border-sky-500 cursor-pointer"
          >
            <option value="all">עמדה: הכל</option>
            {availablePositions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          {(filter.preset !== 'all' || filter.stackBb !== 'all' || filter.heroPos !== 'all' || filter.leakKey) && (
            <button
              type="button"
              onClick={() =>
                setFilter({ preset: 'all', stackBb: 'all', heroPos: 'all', leakKey: null })
              }
              title="איפוס סינון"
              className="p-2 rounded-xl bg-[#0e1522] border border-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}

          {mode === 'uploads' && (
            <button
              type="button"
              onClick={() => setShowUploadBox((v) => !v)}
              className="px-3 py-2 rounded-xl bg-sky-600/20 border border-sky-500/40 text-sky-300 text-xs font-semibold hover:bg-sky-600/30 transition cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>ייבוא ספוט</span>
            </button>
          )}
        </div>
      </div>

      {/* Optional Upload Panel */}
      {mode === 'uploads' && showUploadBox && (
        <div className="bg-[#0e1522] border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <Upload className="w-4 h-4 text-sky-400" />
              <span>העלאת ספוט מותאם אישית (JSON)</span>
            </div>
            <button
              type="button"
              onClick={() => setShowUploadBox(false)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              סגור
            </button>
          </div>
          <textarea
            value={uploadText}
            onChange={(e) => setUploadText(e.target.value)}
            rows={7}
            dir="ltr"
            className="w-full rounded-xl bg-[#080d16] border border-slate-800 p-3 text-xs font-mono text-slate-200 outline-none focus:border-sky-500"
          />
          {uploadError && <div className="text-xs text-rose-400">{uploadError}</div>}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleImportJson}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition cursor-pointer"
            >
              שמור והוסף
            </button>
          </div>
        </div>
      )}

      {/* Main Centered Table Arena */}
      {activeSpot ? (
        <div className={`grid gap-4 items-start ${showRangeTable ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'}`}>
          <section
            className={`${
              showRangeTable ? 'lg:col-span-7' : 'max-w-3xl mx-auto w-full'
            } bg-[#0e1522] border border-slate-800/80 rounded-2xl p-4 sm:p-5 space-y-4`}
          >
            {/* Minimal Spot Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-sm font-bold text-white ltr">{activeSpot.chart.title}</span>
                <span className="text-xs text-slate-400">·</span>
                <span className="text-xs text-slate-400">{activeSpot.difficultyTag}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRngMode((v) => !v)}
                  title="מצב RNG (0-99)"
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer inline-flex items-center gap-1 ${
                    rngMode
                      ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200'
                      : 'bg-[#080d16] border-slate-800 text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span className="ltr">RNG</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleBookmark(activeSpot)}
                  title="שמור ספוט"
                  className={`p-1.5 rounded-lg border transition cursor-pointer ${
                    isBookmarked
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                      : 'border-slate-800 bg-[#080d16] text-slate-400 hover:text-white'
                  }`}
                >
                  {isBookmarked ? (
                    <BookmarkCheck className="w-4 h-4" />
                  ) : (
                    <Bookmark className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Clear Hebrew Action Line Summary */}
            <div className="rounded-xl bg-[#090e15] border border-slate-800/80 px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs sm:text-sm font-medium text-slate-200 leading-relaxed">
                {activeSpot.actionLine}
              </div>
              <span className="text-[11px] font-mono-num text-amber-300/90 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-md shrink-0 ltr">
                Pot {activeSpot.potBb}bb
              </span>
            </div>

            {/* Clean Poker Table with Chips */}
            <PokerTable spot={activeSpot} rngMode={rngMode} />

            {/* Action Buttons (Before Acting) OR Compact Zero-Scroll Feedback (After Acting) */}
            {!grade ? (
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 sm:gap-2.5 justify-center pt-1" dir="ltr">
                {activeSpot.options.map((opt) => {
                  const bg = ACTION_HEX[opt.color] ?? ACTION_HEX.BLUE;
                  return (
                    <button
                      key={opt.rawAction}
                      type="button"
                      onClick={() => handleAction(opt.rawAction)}
                      style={{ backgroundColor: bg }}
                      className="action-btn px-4 sm:px-5 py-2.5 rounded-xl text-white text-sm font-semibold flex items-center justify-center min-w-[128px] cursor-pointer"
                    >
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2.5 pt-1">
                {/* Compact Feedback Strip (1-line summary + frequency bar) */}
                <div className="rounded-xl bg-[#0a101b] border border-slate-800/90 p-3 sm:p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-bold border shrink-0 ${
                          grade.status === 'exact'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            : grade.status === 'mixed' || grade.status === 'inaccuracy'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                              : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                        }`}
                      >
                        {grade.status === 'exact'
                          ? 'מדויק'
                          : grade.status === 'mixed'
                            ? 'מיקס תקין'
                            : grade.status === 'inaccuracy'
                              ? 'תדירות נמוכה'
                              : 'טעות'}
                      </span>

                      <span className="text-xs sm:text-sm font-semibold text-slate-100 truncate">
                        <span className="ltr text-amber-300">{activeSpot.hand}</span> · בחרת{' '}
                        <span className="ltr text-slate-200">{grade.chosenLabel}</span> (
                        <span className="ltr font-mono-num">{grade.chosenFrequency}%</span>) · מובילה:{' '}
                        <span className="ltr text-white">{grade.bestLabel}</span> (
                        <span className="ltr font-mono-num">{grade.bestFrequency}%</span>)
                      </span>
                    </div>

                    {/* Desktop Quick Range Toggle */}
                    <button
                      type="button"
                      onClick={() => setShowRangeTable((v) => !v)}
                      className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-semibold transition cursor-pointer shrink-0"
                    >
                      <Grid2x2 className="w-3.5 h-3.5" />
                      <span>{showRangeTable ? 'הסתר טבלת טווחים' : 'טבלת טווחים'}</span>
                    </button>
                  </div>

                  {/* Frequency Breakdown Bar */}
                  <div
                    className="w-full h-2 rounded-full overflow-hidden flex bg-black/40 border border-white/10"
                    dir="ltr"
                  >
                    {activeSpot.options
                      .filter((o) => o.frequency > 0)
                      .map((o) => (
                        <div
                          key={o.rawAction}
                          style={{
                            width: `${o.frequency}%`,
                            backgroundColor: ACTION_HEX[o.color],
                          }}
                          className="h-full"
                        />
                      ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-xs">
                      {activeSpot.options
                        .filter((o) => o.frequency > 0)
                        .map((o) => (
                          <span key={o.rawAction} className="inline-flex items-center gap-1.5 text-slate-300">
                            <span
                              className="w-2 h-2 rounded-sm inline-block"
                              style={{ backgroundColor: ACTION_HEX[o.color] }}
                            />
                            <span className="ltr">{o.label}</span>
                            <strong className="font-mono-num text-white ltr">{o.frequency}%</strong>
                          </span>
                        ))}
                    </div>
                  </div>
                </div>

                {/* Desktop Inline Next Hand Button (right where actions were — zero scroll!) */}
                <button
                  type="button"
                  onClick={() => dealNext()}
                  className="hidden md:inline-flex w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition cursor-pointer items-center justify-center shadow-lg shadow-emerald-950/40"
                >
                  <span>ליד הבאה</span>
                </button>
              </div>
            )}
          </section>

          {/* On-Demand Range Table Panel */}
          {showRangeTable && (
            <div className="lg:col-span-5">
              <RangeMatrix
                chart={activeSpot.chart}
                highlightHand={activeSpot.hand}
                veiled={!grade}
                collapsible={false}
                defaultOpen
                title="טבלת טווחים"
              />
            </div>
          )}
        </div>
      ) : (
        <div className="max-w-3xl mx-auto bg-[#0e1522] border border-slate-800/80 rounded-2xl p-10 text-center space-y-3">
          <div className="text-sm font-semibold text-slate-200">
            לא נמצאו ספוטים לסינון שבחרת
          </div>
          <button
            type="button"
            onClick={() =>
              setFilter({ preset: 'all', stackBb: 'all', heroPos: 'all', leakKey: null })
            }
            className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold cursor-pointer"
          >
            אפס סינון
          </button>
        </div>
      )}

      {/* Clean Compact Stats Strip Below the Table (like reference player card) */}
      <section className="max-w-3xl mx-auto bg-[#0e1522] border border-slate-800/80 rounded-2xl p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Stat 1: Session & Daily */}
          <div className="rounded-xl bg-[#090e18] border border-slate-800/80 p-3 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>דיוק סשן</span>
              <span className="font-mono-num ltr">
                {dailyCapped}/{daily.goal} יומי
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-bold text-emerald-400 font-mono-num ltr">
                {sessionAccuracy}%
              </span>
              <span className="text-xs text-slate-500 font-mono-num ltr">
                ({sessionStats.correct}/{sessionStats.total})
              </span>
            </div>
          </div>

          {/* Stat 2: Streak */}
          <div className="rounded-xl bg-[#090e18] border border-slate-800/80 p-3 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>רצף מדויק</span>
              <span className="font-mono-num">שיא: {streak.best}</span>
            </div>
            <div className="text-xl font-bold text-amber-400 font-mono-num ltr">
              {streak.current} <span className="text-xs font-normal text-slate-400">ברצף</span>
            </div>
          </div>

          {/* Stat 3: Working On Switcher */}
          <div className="rounded-xl bg-[#090e18] border border-slate-800/80 p-3 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>מתאמנים על</span>
              <span className="font-mono-num text-slate-500">{activePool.length} ספוטים</span>
            </div>
            <select
              aria-label="החלף מיקוד ליק"
              value={filter.leakKey ?? ''}
              onChange={(e) => {
                const val = e.target.value || null;
                setFilter((f) => ({ ...f, leakKey: val }));
                if (val) setMode('leaks');
              }}
              className="bg-transparent text-xs font-semibold text-slate-100 outline-none cursor-pointer truncate"
            >
              <option value="" className="bg-[#0e1522]">
                {activeSpot ? activeSpot.leakTitle : 'בחר מיקוד...'}
              </option>
              {availableLeakKeys.map((lk) => (
                <option key={lk.key} value={lk.key} className="bg-[#0e1522]">
                  {lk.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>
      {/* Mobile Sticky Bottom Bar (< 768px) — Thumb-friendly Next Hand + Range Table Toggle */}
      {activeSpot && grade && (
        <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0b1019]/95 backdrop-blur-md border-t border-slate-800/90 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_28px_rgba(0,0,0,0.55)]">
          <div className="max-w-lg mx-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => dealNext()}
              className="flex-1 py-3 rounded-xl bg-emerald-600 active:bg-emerald-500 text-white text-sm font-bold transition cursor-pointer shadow-lg shadow-emerald-950/40"
            >
              ליד הבאה
            </button>
            <button
              type="button"
              onClick={() => setShowRangeTable((v) => !v)}
              className={`px-3.5 py-3 rounded-xl border text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 shrink-0 ${
                showRangeTable
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                  : 'bg-[#121926] border-slate-700 text-slate-200'
              }`}
            >
              <Grid2x2 className="w-4 h-4" />
              <span>{showRangeTable ? 'הסתר' : 'טווחים'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
