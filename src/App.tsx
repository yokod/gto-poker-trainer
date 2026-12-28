import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnalyzeView } from './components/AnalyzeView';
import { DrillView } from './components/DrillView';
import { HomeView } from './components/HomeView';
import { LeaksView } from './components/LeaksView';
import { ResultsView } from './components/ResultsView';
import { CASH_SPOTS } from './data/cashSpots';
import { sanitizeChart } from './engine/spotEngine';
import {
  computeLeakRankings,
  loadAttempts,
  loadDailyProgress,
  loadSavedSpots,
  loadStreak,
  loadUploadedSpots,
  saveAttempts,
  saveDailyProgress,
  saveSavedSpots,
  saveStreak,
  saveUploadedSpots,
} from './engine/storage';
import type {
  ActiveDrillSpot,
  AttemptLog,
  GameFormat,
  NavTab,
  RangeChart,
  SavedSpot,
  UploadedSpotInput,
} from './types/poker';

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'home', label: 'ראשי' },
  { id: 'drill', label: 'אימון' },
  { id: 'analyze', label: 'ניתוח ספוט' },
  { id: 'results', label: 'תוצאות' },
  { id: 'leaks', label: 'ניתוח ליקים' },
];

function readInitialUrlState(): { tab: NavTab; leakKey: string | null } {
  const params = new URLSearchParams(window.location.search);
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '');
  const rawTab = (params.get('tab') || path || 'drill') as NavTab;
  const validTabs: NavTab[] = ['home', 'drill', 'analyze', 'results', 'leaks'];
  return {
    tab: validTabs.includes(rawTab) ? rawTab : 'drill',
    leakKey: params.get('leakKey'),
  };
}

export default function App() {
  const initial = useMemo(() => readInitialUrlState(), []);

  const [nav, setNav] = useState<NavTab>(initial.tab);
  const [format, setFormat] = useState<GameFormat>('tournament');
  const [tournamentCharts, setTournamentCharts] = useState<RangeChart[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [attempts, setAttempts] = useState<AttemptLog[]>(() => loadAttempts());
  const [savedSpots, setSavedSpots] = useState<SavedSpot[]>(() => loadSavedSpots());
  const [uploadedSpots, setUploadedSpots] = useState<UploadedSpotInput[]>(() => loadUploadedSpots());
  const [streak, setStreak] = useState(() => loadStreak());
  const [daily, setDaily] = useState(() => loadDailyProgress());

  const [targetLeakKey, setTargetLeakKey] = useState<string | null>(initial.leakKey);
  const [targetSpotId, setTargetSpotId] = useState<string | null>(null);
  const [targetHand, setTargetHand] = useState<string | null>(null);

  // Load 507 real Tournament charts from public/data/ranges.json
  useEffect(() => {
    let active = true;
    fetch('/data/ranges.json')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: RangeChart[]) => {
        if (!active) return;
        const normalized = data.map((c) => sanitizeChart({ ...c, format: 'tournament' as const }));
        setTournamentCharts(normalized);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'שגיאה בטעינת ranges.json');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeCharts = useMemo(
    () => (format === 'tournament' ? tournamentCharts : CASH_SPOTS),
    [format, tournamentCharts]
  );

  const leaks = useMemo(
    () => computeLeakRankings(attempts, format),
    [attempts, format]
  );

  const navigateTo = useCallback((tab: NavTab, leakKey?: string | null) => {
    setNav(tab);
    const url = new URL(window.location.href);
    url.pathname = tab === 'drill' ? '/drill' : '/';
    url.searchParams.set('tab', tab);
    if (leakKey) {
      url.searchParams.set('leakKey', leakKey);
    } else {
      url.searchParams.delete('leakKey');
    }
    window.history.replaceState({}, '', url.toString());
  }, []);

  const handleDrillLeak = useCallback(
    (leakKey: string) => {
      setTargetLeakKey(leakKey);
      setTargetSpotId(null);
      setTargetHand(null);
      navigateTo('drill', leakKey);
    },
    [navigateTo]
  );

  const handleDrillSpot = useCallback(
    (spotId: string, hand?: string) => {
      setTargetLeakKey(null);
      setTargetSpotId(spotId);
      setTargetHand(hand ?? null);
      navigateTo('drill');
    },
    [navigateTo]
  );

  const handleClearInitialTarget = useCallback(() => {
    setTargetLeakKey(null);
    setTargetSpotId(null);
    setTargetHand(null);
  }, []);

  const handleRecordAttempt = useCallback((attempt: AttemptLog) => {
    setAttempts((prev) => {
      const next = [...prev, attempt];
      saveAttempts(next);
      return next;
    });

    setStreak((prev) => {
      const current = attempt.isCorrect ? prev.current + 1 : 0;
      const best = Math.max(prev.best, current);
      const next = { current, best };
      saveStreak(next);
      return next;
    });

    setDaily((prev) => {
      const next = {
        ...prev,
        completed: prev.completed + 1,
        correct: prev.correct + (attempt.isCorrect ? 1 : 0),
      };
      saveDailyProgress(next);
      return next;
    });
  }, []);

  const handleToggleBookmark = useCallback((spot: ActiveDrillSpot) => {
    const key = `${spot.spotId}:${spot.hand}`;
    setSavedSpots((prev) => {
      const exists = prev.some((s) => s.key === key);
      const next = exists
        ? prev.filter((s) => s.key !== key)
        : [
            {
              key,
              spotId: spot.spotId,
              format: spot.format,
              leakKey: spot.leakKey,
              leakTitle: spot.leakTitle,
              title: spot.chart.title,
              stackBb: spot.stackBb,
              heroPos: spot.heroPos,
              villainPos: spot.villainPos,
              hand: spot.hand,
              savedAt: Date.now(),
            },
            ...prev,
          ];
      saveSavedSpots(next);
      return next;
    });
  }, []);

  const handleRemoveSavedSpot = useCallback((key: string) => {
    setSavedSpots((prev) => {
      const next = prev.filter((s) => s.key !== key);
      saveSavedSpots(next);
      return next;
    });
  }, []);

  const handleAddUploadedSpot = useCallback((spot: UploadedSpotInput) => {
    setUploadedSpots((prev) => {
      const next = [spot, ...prev.filter((x) => x.id !== spot.id)];
      saveUploadedSpots(next);
      return next;
    });
  }, []);

  const handleClearHistory = useCallback(() => {
    setAttempts([]);
    saveAttempts([]);
    setStreak({ current: 0, best: 0 });
    saveStreak({ current: 0, best: 0 });
  }, []);

  return (
    <div className="min-h-screen bg-[#090c12] text-slate-100">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 space-y-4">
        {/* Global Top Navigation & Format Toggle */}
        <header className="bg-[#11151f] border border-slate-800/80 rounded-2xl px-4 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            {/* Brand */}
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="flex items-center gap-2.5 text-right cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500/25 to-sky-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 font-bold text-xs tracking-wider ltr">
                GTO
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight text-white leading-tight">
                  מאמן פוקר <span className="ltr">GTO</span>
                </div>
                <div className="text-[11px] text-slate-400 leading-tight">
                  מנוע ליקים ופריפלופ
                </div>
              </div>
            </button>

            {/* Primary Nav */}
            <nav className="flex items-center gap-1 overflow-x-auto whitespace-nowrap border-r border-slate-800 pr-4">
              {NAV_ITEMS.map((item) => {
                const active = nav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Global Format Toggle: Tournament | Cash */}
          <div className="flex items-center justify-between lg:justify-end gap-3">
            <div className="inline-flex items-center p-0.5 rounded-xl bg-[#0b0e14] border border-slate-800">
              <button
                type="button"
                onClick={() => setFormat('tournament')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  format === 'tournament'
                    ? 'bg-[#171d2b] text-white border border-slate-700/80 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                טורנירים
              </button>
              <button
                type="button"
                onClick={() => setFormat('cash')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  format === 'cash'
                    ? 'bg-[#171d2b] text-white border border-slate-700/80 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                קאש
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        {loading && format === 'tournament' ? (
          <div className="bg-[#11151f] border border-slate-800/80 rounded-2xl p-12 text-center text-sm text-slate-400">
            טוען 507 טבלאות <span className="ltr">GTO</span>...
          </div>
        ) : loadError && format === 'tournament' ? (
          <div className="bg-rose-950/30 border border-rose-500/30 rounded-2xl p-6 text-center text-sm text-rose-300">
            שגיאה בטעינת הנתונים: {loadError}
          </div>
        ) : (
          <main>
            {nav === 'home' && (
              <HomeView
                format={format}
                totalCharts={activeCharts.length}
                attempts={attempts}
                leaks={leaks}
                savedSpots={savedSpots}
                streak={streak}
                daily={daily}
                onNavigate={navigateTo}
                onDrillLeak={handleDrillLeak}
              />
            )}

            {nav === 'drill' && (
              <DrillView
                format={format}
                charts={activeCharts}
                uploadedSpots={uploadedSpots}
                leaks={leaks}
                savedSpots={savedSpots}
                streak={streak}
                daily={daily}
                initialLeakKey={targetLeakKey}
                initialSpotId={targetSpotId}
                initialHand={targetHand}
                onClearInitialTarget={handleClearInitialTarget}
                onRecordAttempt={handleRecordAttempt}
                onToggleBookmark={handleToggleBookmark}
                onAddUploadedSpot={handleAddUploadedSpot}
              />
            )}

            {nav === 'analyze' && (
              <AnalyzeView
                format={format}
                charts={activeCharts}
                onDrillSpot={(id) => handleDrillSpot(id)}
              />
            )}

            {nav === 'results' && (
              <ResultsView
                format={format}
                attempts={attempts}
                savedSpots={savedSpots}
                onDrillSavedSpot={(s) => handleDrillSpot(s.spotId, s.hand)}
                onRemoveSavedSpot={handleRemoveSavedSpot}
                onClearHistory={handleClearHistory}
              />
            )}

            {nav === 'leaks' && (
              <LeaksView
                format={format}
                leaks={leaks}
                onDrillLeak={handleDrillLeak}
              />
            )}
          </main>
        )}
      </div>
    </div>
  );
}
