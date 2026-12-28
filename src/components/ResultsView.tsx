import React, { useMemo } from 'react';
import { Bookmark, Crosshair, Trash2 } from 'lucide-react';
import type { AttemptLog, GameFormat, SavedSpot } from '../types/poker';

interface ResultsViewProps {
  format: GameFormat;
  attempts: AttemptLog[];
  savedSpots: SavedSpot[];
  onDrillSavedSpot: (spot: SavedSpot) => void;
  onRemoveSavedSpot: (key: string) => void;
  onClearHistory: () => void;
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  format,
  attempts,
  savedSpots,
  onDrillSavedSpot,
  onRemoveSavedSpot,
  onClearHistory,
}) => {
  const formatAttempts = useMemo(
    () => attempts.filter((a) => a.format === format).slice().reverse(),
    [attempts, format]
  );

  const byStack = useMemo(() => {
    const map = new Map<number, { total: number; correct: number }>();
    for (const a of formatAttempts) {
      const cur = map.get(a.stackBb) ?? { total: 0, correct: 0 };
      cur.total += 1;
      if (a.isCorrect) cur.correct += 1;
      map.set(a.stackBb, cur);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([stackBb, stats]) => ({
        stackBb,
        ...stats,
        accuracy: Math.round((stats.correct / stats.total) * 100),
      }));
  }, [formatAttempts]);

  const formatSaved = useMemo(
    () => savedSpots.filter((s) => s.format === format),
    [savedSpots, format]
  );

  return (
    <div className="space-y-5">
      {/* Stack Accuracy Breakdown */}
      <section className="bg-[#11151f] border border-slate-800/80 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-base font-bold text-white">תוצאות וסטטיסטיקות</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              פירוט דיוק לפי עומק ערימה ({format === 'tournament' ? 'טורנירים' : 'קאש'})
            </p>
          </div>
          {attempts.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 text-xs font-medium transition cursor-pointer inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>אפס היסטוריה</span>
            </button>
          )}
        </div>

        {byStack.length === 0 ? (
          <div className="rounded-xl bg-[#0b0e14] border border-slate-800/80 p-6 text-center text-xs text-slate-400">
            עדיין לא נרשמו ידיים בפורמט זה. התחל לתרגל כדי לראות את התפלגות הדיוק שלך לפי בליינדים.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {byStack.map((row) => (
              <div
                key={row.stackBb}
                className="rounded-xl bg-[#0b0e14] border border-slate-800/80 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-300 font-mono-num ltr">
                    {row.stackBb}bb
                  </span>
                  <span className="text-xs text-slate-500 font-mono-num">
                    {row.correct}/{row.total}
                  </span>
                </div>
                <div className="text-xl font-bold text-white font-mono-num ltr">{row.accuracy}%</div>
                <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
                  <div
                    className={`h-full ${row.accuracy >= 75 ? 'bg-emerald-500' : row.accuracy >= 55 ? 'bg-amber-500' : 'bg-rose-500'}`}
                    style={{ width: `${row.accuracy}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Saved / Bookmarked Spots */}
      <section className="bg-[#11151f] border border-slate-800/80 rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Bookmark className="w-4 h-4 text-amber-400" />
          <h2 className="text-sm font-bold text-white">ספוטים שמורים לחזרה ({formatSaved.length})</h2>
        </div>

        {formatSaved.length === 0 ? (
          <div className="rounded-xl bg-[#0b0e14] border border-slate-800/80 p-5 text-center text-xs text-slate-400">
            לא שמרת ספוטים עדיין. לחץ על "שמור" בכרטיס הספוט בזמן האימון כדי לחזור אליו כאן.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {formatSaved.map((s) => (
              <div
                key={s.key}
                className="rounded-xl bg-[#0b0e14] border border-slate-800/80 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-xs font-bold font-mono-num ltr">
                      {s.hand}
                    </span>
                    <span className="text-xs font-bold text-white truncate ltr">{s.title}</span>
                  </div>
                  <div className="text-xs text-slate-400 truncate">
                    <span className="ltr font-mono-num">{s.stackBb}bb</span> · {s.leakTitle}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onDrillSavedSpot(s)}
                    className="p-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white transition cursor-pointer"
                    title="תרגל ספוט זה"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveSavedSpot(s.key)}
                    className="p-2 rounded-lg bg-slate-900 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition cursor-pointer"
                    title="הסר משמורים"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Attempts Table */}
      <section className="bg-[#11151f] border border-slate-800/80 rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-white">היסטוריית ידיים אחרונות ({formatAttempts.length})</h2>
        {formatAttempts.length === 0 ? (
          <div className="text-xs text-slate-400">אין ידיים להצגה.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 px-2 font-medium">יד</th>
                  <th className="py-2 px-2 font-medium">ערימה</th>
                  <th className="py-2 px-2 font-medium">ספוט / ליק</th>
                  <th className="py-2 px-2 font-medium">בחירה שלך</th>
                  <th className="py-2 px-2 font-medium">מובילה (GTO)</th>
                  <th className="py-2 px-2 font-medium">תדירות</th>
                  <th className="py-2 px-2 font-medium">תוצאה</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {formatAttempts.slice(0, 40).map((a) => (
                  <tr key={a.id} className="hover:bg-slate-900/40">
                    <td className="py-2.5 px-2 font-bold text-white font-mono-num ltr">{a.hand}</td>
                    <td className="py-2.5 px-2 text-amber-300 font-mono-num ltr">{a.stackBb}bb</td>
                    <td className="py-2.5 px-2 text-slate-300">{a.leakTitle}</td>
                    <td className="py-2.5 px-2 text-slate-200 ltr">{a.chosenAction}</td>
                    <td className="py-2.5 px-2 text-slate-400 ltr">{a.bestAction}</td>
                    <td className="py-2.5 px-2 font-mono-num text-slate-300 ltr">{a.gtoFrequency}%</td>
                    <td className="py-2.5 px-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          a.status === 'exact'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : a.status === 'mixed'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {a.status === 'exact' ? 'מדויק' : a.status === 'mixed' ? 'מיקס' : 'טעות'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
