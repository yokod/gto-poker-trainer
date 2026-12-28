import React from 'react';
import { ArrowLeft, Bookmark, Crosshair, Flame, Layers, TrendingDown } from 'lucide-react';
import type { DailyProgress, StreakState } from '../engine/storage';
import type { AttemptLog, GameFormat, LeakSummary, NavTab, SavedSpot } from '../types/poker';

interface HomeViewProps {
  format: GameFormat;
  totalCharts: number;
  attempts: AttemptLog[];
  leaks: LeakSummary[];
  savedSpots: SavedSpot[];
  streak: StreakState;
  daily: DailyProgress;
  onNavigate: (tab: NavTab) => void;
  onDrillLeak: (leakKey: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  format,
  totalCharts,
  attempts,
  leaks,
  savedSpots,
  streak,
  daily,
  onNavigate,
  onDrillLeak,
}) => {
  const formatAttempts = attempts.filter((a) => a.format === format);
  const overallAccuracy = formatAttempts.length
    ? Math.round(
        (formatAttempts.filter((a) => a.isCorrect).length / formatAttempts.length) * 100
      )
    : 0;
  const dailyCapped = Math.min(daily.completed, daily.goal);

  return (
    <div className="space-y-5">
      {/* Hero Banner */}
      <section className="bg-gradient-to-l from-[#121a28] via-[#11151f] to-[#0e1918] border border-slate-800/90 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-xs font-semibold text-emerald-300">
            <span>{format === 'tournament' ? 'מצב טורנירים · 8-Max MTT' : 'מצב קאש · 6-Max 100bb'}</span>
            <span>·</span>
            <span className="font-mono-num">{totalCharts} טבלאות פעילות</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            מאמן פוקר <span className="ltr">GTO</span> ומנוע זיהוי ליקים
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            תרגול מהיר עם קיצורי מקלדת, ניקוד לא-בינארי למיקסים גבוליים, טווחי{' '}
            <span className="ltr text-slate-300">Rejam ≤30bb</span>, מטריצות{' '}
            <span className="ltr text-slate-300">13×13</span> ומעקב אוטומטי אחר נקודות התורפה שלך.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('drill')}
            className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold shadow-lg shadow-emerald-950/50 transition cursor-pointer inline-flex items-center gap-2"
          >
            <Crosshair className="w-4 h-4" />
            <span>התחל אימון יומי ({dailyCapped}/{daily.goal})</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('analyze')}
            className="px-4 py-3 rounded-xl bg-[#0b0e14] hover:bg-slate-900 border border-slate-700 text-slate-200 text-sm font-semibold transition cursor-pointer inline-flex items-center gap-2"
          >
            <Layers className="w-4 h-4" />
            <span>חקור טווחים</span>
          </button>
        </div>
      </section>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-[#11151f] border border-slate-800/80 rounded-xl p-4 space-y-1.5">
          <div className="text-xs text-slate-400 font-medium">דיוק מצטבר ({format === 'tournament' ? 'טורנירים' : 'קאש'})</div>
          <div className="text-2xl font-bold text-white font-mono-num ltr">{overallAccuracy}%</div>
          <div className="text-xs text-slate-500 font-mono-num">{formatAttempts.length} ידיים שתורגלו</div>
        </div>

        <div className="bg-[#11151f] border border-slate-800/80 rounded-xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
            <span>התקדמות יומית</span>
            <span className="font-mono-num ltr">{dailyCapped}/{daily.goal}</span>
          </div>
          <div className="text-2xl font-bold text-white font-mono-num ltr">
            {Math.round((dailyCapped / daily.goal) * 100)}%
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#0b0e14] overflow-hidden">
            <div
              className="h-full bg-emerald-500"
              style={{ width: `${(dailyCapped / daily.goal) * 100}%` }}
            />
          </div>
        </div>

        <div className="bg-[#11151f] border border-slate-800/80 rounded-xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
            <span>רצף נוכחי</span>
            <Flame className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono-num ltr">{streak.current}</div>
          <div className="text-xs text-slate-500">שיא כל הזמנים: <span className="font-mono-num text-slate-300">{streak.best}</span></div>
        </div>

        <div className="bg-[#11151f] border border-slate-800/80 rounded-xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
            <span>ספוטים שמורים</span>
            <Bookmark className="w-3.5 h-3.5 text-sky-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono-num ltr">{savedSpots.length}</div>
          <button
            type="button"
            onClick={() => onNavigate('results')}
            className="text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
          >
            צפה בשמורים ובתוצאות
          </button>
        </div>
      </div>

      {/* Top Leaks Preview */}
      <section className="bg-[#11151f] border border-slate-800/80 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingDown className="w-4 h-4 text-rose-400" />
            <h2 className="text-sm font-bold text-white">הליקים המובילים שלך לטיפול מיידי</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('leaks')}
            className="text-xs font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>לכל ניתוח הליקים</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        {leaks.length === 0 ? (
          <div className="rounded-xl bg-[#0b0e14] border border-slate-800/80 p-6 text-center space-y-2">
            <div className="text-sm font-medium text-slate-300">עדיין אין מספיק נתונים לזיהוי ליקים</div>
            <p className="text-xs text-slate-500">
              תרגל כמה ידיים במסך האימון — המנוע ידרג אוטומטית את הספוטים עם אחוז הטעויות הגבוה ביותר.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {leaks.slice(0, 3).map((leak) => (
              <div
                key={leak.leakKey}
                className="rounded-xl bg-[#0b0e14] border border-slate-800/80 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono-num text-slate-400 ltr">{leak.leakKey}</span>
                    <span className="px-2 py-0.5 rounded text-xs font-bold bg-rose-500/15 text-rose-300 border border-rose-500/25 font-mono-num ltr">
                      {leak.errorRate}% טעות
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-100">{leak.leakTitle}</div>
                  <div className="text-xs text-slate-500">
                    {leak.mistakes} טעויות מתוך {leak.attempts} ידיים · פער תדירות ממוצע{' '}
                    <span className="ltr font-mono-num text-slate-300">{leak.avgFrequencyGap}%</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDrillLeak(leak.leakKey)}
                  className="w-full py-2 rounded-lg bg-slate-800 hover:bg-emerald-600 text-slate-100 text-xs font-semibold transition cursor-pointer"
                >
                  תרגל ליק זה
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
