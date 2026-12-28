import React, { useEffect, useMemo, useState } from 'react';
import { Crosshair, Search } from 'lucide-react';
import { getActionLine, getLeakKey, getLeakTitle, isRejamChart, isVsJamChart } from '../engine/spotEngine';
import type { GameFormat, RangeChart } from '../types/poker';
import { RangeMatrix } from './RangeMatrix';

interface AnalyzeViewProps {
  format: GameFormat;
  charts: RangeChart[];
  onDrillSpot: (spotId: string) => void;
}

export const AnalyzeView: React.FC<AnalyzeViewProps> = ({ format, charts, onDrillSpot }) => {
  const [stackFilter, setStackFilter] = useState<number | 'all'>('all');
  const [scenarioFilter, setScenarioFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');

  const availableStacks = useMemo(
    () => Array.from(new Set(charts.map((c) => c.stack_bb))).sort((a, b) => a - b),
    [charts]
  );

  const filteredCharts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return charts.filter((c) => {
      if (stackFilter !== 'all' && c.stack_bb !== stackFilter) return false;
      if (scenarioFilter === 'REJAM' && !isRejamChart(c)) return false;
      else if (scenarioFilter === 'VS_JAM' && !isVsJamChart(c)) return false;
      else if (
        scenarioFilter !== 'all' &&
        scenarioFilter !== 'REJAM' &&
        scenarioFilter !== 'VS_JAM' &&
        c.scenario !== scenarioFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${c.title} ${c.hero_pos} ${c.villain_pos ?? ''} ${c.stack_bb}bb ${getLeakTitle(c)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [charts, stackFilter, scenarioFilter, searchQuery]);

  useEffect(() => {
    if (filteredCharts.length > 0 && !filteredCharts.some((c) => c.id === selectedId)) {
      setSelectedId(filteredCharts[0].id);
    }
  }, [filteredCharts, selectedId]);

  const selectedChart = useMemo(
    () => filteredCharts.find((c) => c.id === selectedId) ?? filteredCharts[0] ?? null,
    [filteredCharts, selectedId]
  );

  return (
    <div className="space-y-4">
      {/* Filter Header */}
      <section className="bg-[#11151f] border border-slate-800/80 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-white">ניתוח ספוטים וטווחי <span className="ltr">GTO</span></h1>
          <p className="text-xs text-slate-400 mt-0.5">
            סייר מלא ב־{charts.length} טבלאות ({format === 'tournament' ? 'טורנירים 8-Max' : 'קאש 6-Max'}) · בדוק תדירויות מדויקות לכל יד
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="חפש עמדה או ספוט (CO, UTG)..."
              className="bg-[#0b0e14] border border-slate-700/80 text-slate-100 text-xs rounded-lg pr-8 pl-3 py-1.5 outline-none focus:border-emerald-500 w-52"
            />
          </div>

          <select
            value={scenarioFilter}
            onChange={(e) => setScenarioFilter(e.target.value)}
            className="bg-[#0b0e14] border border-slate-700/80 text-slate-100 text-xs font-medium rounded-lg px-3 py-1.5 outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="all">תרחיש: הכל</option>
            <option value="REJAM">דחיפות / Rejam (≤30bb)</option>
            <option value="VS_JAM">תשלום מול דחיפה</option>
            <option value="RFI">RFI (פתיחה)</option>
            <option value="VS_RFI">VS RFI (3-Bet / Call)</option>
            <option value="VS_3BET">VS 3-Bet (הגנה)</option>
            <option value="VS_4BET">VS 4-Bet</option>
          </select>

          <select
            value={stackFilter === 'all' ? 'all' : String(stackFilter)}
            onChange={(e) => setStackFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            className="bg-[#0b0e14] border border-slate-700/80 text-slate-100 text-xs font-medium rounded-lg px-3 py-1.5 outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="all">ערימה: הכל</option>
            {availableStacks.map((s) => (
              <option key={s} value={s}>
                {s}bb
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Split Browser + Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Spot List */}
        <aside className="lg:col-span-4 bg-[#11151f] border border-slate-800/80 rounded-2xl p-3 space-y-2">
          <div className="flex items-center justify-between px-1 pb-1 border-b border-slate-800/80">
            <span className="text-xs font-semibold text-slate-300">ספוטים זמינים</span>
            <span className="text-xs text-slate-500 font-mono-num">{filteredCharts.length}</span>
          </div>
          <div className="max-h-[540px] overflow-y-auto space-y-1.5 pl-1">
            {filteredCharts.map((c) => {
              const active = selectedChart?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-right px-3 py-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-emerald-600/15 border-emerald-500/50 text-white'
                      : 'bg-[#0b0e14] border-slate-800/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate ltr text-right">{c.title}</div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">{getLeakTitle(c)}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 text-[11px] font-bold font-mono-num shrink-0 ltr">
                    {c.stack_bb}bb
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Matrix Inspector */}
        <div className="lg:col-span-8 space-y-3">
          {selectedChart ? (
            <>
              <div className="bg-[#11151f] border border-slate-800/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25 text-xs font-bold font-mono-num ltr">
                      {selectedChart.stack_bb}bb
                    </span>
                    <span className="text-sm font-bold text-white ltr">{selectedChart.title}</span>
                    <span className="text-xs text-slate-500 font-mono-num ltr">
                      ({getLeakKey(selectedChart)})
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">{getActionLine(selectedChart)}</div>
                </div>

                <button
                  type="button"
                  onClick={() => onDrillSpot(selectedChart.id)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer inline-flex items-center gap-2"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>תרגל ספוט זה עכשיו</span>
                </button>
              </div>

              <RangeMatrix
                chart={selectedChart}
                veiled={false}
                collapsible={false}
                defaultOpen
                title={`טבלת טווחים — ${selectedChart.title}`}
              />
            </>
          ) : (
            <div className="bg-[#11151f] border border-slate-800/80 rounded-2xl p-10 text-center text-sm text-slate-400">
              לא נמצאו טבלאות תואמות לחיפוש.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
