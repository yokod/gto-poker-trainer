import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Lock } from 'lucide-react';
import {
  ACTION_HEX,
  displayActionLabel,
  getCombos,
  getContinueRangePct,
  getMatrixHand,
} from '../engine/spotEngine';
import type { RangeChart } from '../types/poker';

interface RangeMatrixProps {
  chart: RangeChart;
  highlightHand?: string;
  veiled?: boolean;
  collapsible?: boolean;
  defaultOpen?: boolean;
  title?: string;
}

export const RangeMatrix: React.FC<RangeMatrixProps> = ({
  chart,
  highlightHand,
  veiled = false,
  collapsible = true,
  defaultOpen = true,
  title = 'טבלת טווחים',
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [inspectedHand, setInspectedHand] = useState<string | null>(null);

  const activeHand = inspectedHand ?? highlightHand ?? null;
  const continuePct = useMemo(() => getContinueRangePct(chart), [chart]);

  const cells = useMemo(() => {
    const list: Array<{ hand: string; bg: string | null; inRange: boolean }> = [];
    for (let r = 0; r < 13; r++) {
      for (let c = 0; c < 13; c++) {
        const hand = getMatrixHand(r, c);
        const freqs = chart.hands[hand];
        if (!freqs) {
          list.push({ hand, bg: null, inRange: false });
          continue;
        }
        const stops: string[] = [];
        let acc = 0;
        for (const act of chart.actions) {
          const f = freqs[act] ?? 0;
          if (f <= 0) continue;
          const start = (acc * 100).toFixed(2);
          acc += f;
          const end = (Math.min(1, acc) * 100).toFixed(2);
          const hex = ACTION_HEX[chart.action_colors[act] ?? 'BLUE'];
          stops.push(`${hex} ${start}%`, `${hex} ${end}%`);
        }
        const bg =
          stops.length === 0
            ? ACTION_HEX.BLACK
            : stops.length === 2
              ? stops[0].split(' ')[0]
              : `linear-gradient(to right, ${stops.join(', ')})`;
        list.push({ hand, bg, inRange: true });
      }
    }
    return list;
  }, [chart]);

  const inspectedFreqs = activeHand ? chart.hands[activeHand] : undefined;

  return (
    <section className="bg-[#0e1522] border border-slate-800/80 rounded-2xl p-4 space-y-3.5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-bold text-slate-100">{title}</h2>
          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 font-mono-num">
            טווח המשך: <span className="ltr">{continuePct}%</span>
          </span>
        </div>

        {collapsible && (
          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-slate-300 hover:text-white transition cursor-pointer inline-flex items-center gap-1"
          >
            <span>{isOpen ? 'סגור' : 'פתח'}</span>
            {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      {isOpen && (
        <>
          {/* Exact Action Percentages Header */}
          <div
            className="grid gap-2"
            style={{ gridTemplateColumns: `repeat(${Math.max(1, chart.actions.length)}, minmax(0, 1fr))` }}
            dir="ltr"
          >
            {chart.actions.map((act) => {
              const hex = ACTION_HEX[chart.action_colors[act] ?? 'BLUE'];
              const hp = chart.header_pcts?.[act] ?? 0;
              return (
                <div
                  key={act}
                  className="rounded-lg px-2.5 py-1.5 bg-[#080d16] border border-slate-800/80 flex flex-col items-center gap-0.5 relative overflow-hidden"
                >
                  <div style={{ background: hex }} className="absolute top-0 left-0 right-0 h-1" />
                  <div className="text-xs font-semibold text-slate-100 leading-tight mt-0.5 text-center">
                    {displayActionLabel(chart, act)}
                  </div>
                  <div className="text-xs font-bold text-slate-400 font-mono-num">
                    {hp.toFixed(1)}%
                  </div>
                </div>
              );
            })}
          </div>

          {/* 13x13 Grid */}
          <div className="relative">
            <div className="matrix-grid">
              {cells.map((cell) => {
                const isHl = !veiled && highlightHand === cell.hand;
                return (
                  <div
                    key={cell.hand}
                    onMouseEnter={() => !veiled && setInspectedHand(cell.hand)}
                    onClick={() => !veiled && setInspectedHand(cell.hand)}
                    style={cell.bg ? { background: cell.bg } : undefined}
                    className={`matrix-cell ${!cell.inRange ? 'out-of-range' : ''} ${
                      isHl ? 'is-highlighted' : ''
                    }`}
                  >
                    {cell.hand}
                  </div>
                );
              })}
            </div>

            {veiled && (
              <div className="absolute inset-0 rounded-[10px] bg-[#080d16]/92 backdrop-blur-md border border-slate-700/60 flex flex-col items-center justify-center text-center p-6 space-y-2">
                <div className="w-9 h-9 rounded-full bg-slate-800/80 border border-slate-700 flex items-center justify-center text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <div className="text-sm font-semibold text-slate-100">טבלת הטווחים נחשפת אחרי ההחלטה</div>
              </div>
            )}
          </div>

          {/* Inspector Footer */}
          <div className="rounded-xl bg-[#080d16] border border-slate-800/80 px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2 min-h-[38px]">
            {veiled || !activeHand ? (
              <span className="text-slate-400">רחף או לחץ על יד בטבלה כדי לראות תדירויות.</span>
            ) : !inspectedFreqs ? (
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-100 ltr">{activeHand}</span>
                <span className="text-slate-400">({getCombos(activeHand)} קומבואים) · מחוץ לטווח</span>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-slate-100 ltr">{activeHand}</span>
                  <span className="text-slate-400">({getCombos(activeHand)} קומבואים)</span>
                </div>
                <div className="flex flex-wrap items-center gap-3.5">
                  {chart.actions
                    .filter((a) => (inspectedFreqs[a] ?? 0) > 0)
                    .map((a) => {
                      const pct = Math.round((inspectedFreqs[a] ?? 0) * 100);
                      const hex = ACTION_HEX[chart.action_colors[a] ?? 'BLUE'];
                      return (
                        <span key={a} className="inline-flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-sm inline-block"
                            style={{ background: hex }}
                          />
                          <span className="ltr text-slate-200">{displayActionLabel(chart, a)}</span>
                          <strong className="font-mono-num text-white ltr">{pct}%</strong>
                        </span>
                      );
                    })}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
};
