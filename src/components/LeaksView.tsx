import React from 'react';
import { Crosshair, TrendingDown } from 'lucide-react';
import type { GameFormat, LeakSummary } from '../types/poker';

interface LeaksViewProps {
  format: GameFormat;
  leaks: LeakSummary[];
  onDrillLeak: (leakKey: string) => void;
}

export const LeaksView: React.FC<LeaksViewProps> = ({ format, leaks, onDrillLeak }) => {
  return (
    <div className="space-y-4">
      <section className="bg-[#11151f] border border-slate-800/80 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingDown className="w-4 h-4 text-rose-400" />
            <h1 className="text-base font-bold text-white">
              ניתוח ליקים ({format === 'tournament' ? 'טורנירים' : 'קאש'})
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            המנוע מקבץ את כל הניסיונות שלך לפי <span className="ltr font-mono-num">leakKey</span> ומדרג לפי אחוז טעויות ופער תדירות מול <span className="ltr">GTO</span>.
          </p>
        </div>
        <span className="px-3 py-1 rounded-lg bg-[#0b0e14] border border-slate-800 text-xs text-slate-300 font-mono-num">
          {leaks.length} קטגוריות מנותחות
        </span>
      </section>

      {leaks.length === 0 ? (
        <div className="bg-[#11151f] border border-slate-800/80 rounded-2xl p-10 text-center space-y-2">
          <div className="text-sm font-semibold text-slate-200">עדיין לא נאספו מספיק נתונים</div>
          <p className="text-xs text-slate-400">
            בצע מספר החלטות במסך האימון — הליקים שלך יופיעו כאן אוטומטית עם כפתור תרגול ישיר לכל ליק.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {leaks.map((leak, idx) => {
            const severity =
              leak.errorRate >= 40
                ? { label: 'קריטי', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' }
                : leak.errorRate >= 20
                  ? { label: 'בינוני', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' }
                  : { label: 'יציב', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' };

            return (
              <div
                key={leak.leakKey}
                className="bg-[#11151f] border border-slate-800/80 hover:border-slate-700 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#0b0e14] border border-slate-800 flex items-center justify-center text-xs font-bold text-slate-400 font-mono-num shrink-0">
                    #{idx + 1}
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white">{leak.leakTitle}</span>
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${severity.cls}`}>
                        {severity.label}
                      </span>
                      <span className="text-xs font-mono-num text-slate-500 ltr">{leak.leakKey}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                      <span>
                        אחוז טעויות:{' '}
                        <strong className="text-rose-300 font-mono-num ltr">{leak.errorRate}%</strong>
                      </span>
                      <span>
                        פער תדירות ממוצע:{' '}
                        <strong className="text-slate-200 font-mono-num ltr">{leak.avgFrequencyGap}%</strong>
                      </span>
                      <span>
                        מדגם:{' '}
                        <strong className="text-slate-200 font-mono-num">
                          {leak.mistakes}/{leak.attempts}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onDrillLeak(leak.leakKey)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-2 shrink-0"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>תרגל ליק זה</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
