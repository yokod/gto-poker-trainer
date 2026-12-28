import React from 'react';
import { POSITIONS_6MAX, POSITIONS_8MAX, isVsJamChart } from '../engine/spotEngine';
import type { ActiveDrillSpot, Card } from '../types/poker';

interface PokerTableProps {
  spot: ActiveDrillSpot;
  rngMode: boolean;
}

const CARD_STYLES: Record<Card['suit'], { bg: string; border: string }> = {
  '♣': { bg: 'linear-gradient(180deg, #257a2e 0%, #195620 100%)', border: '#3d9b48' },
  '♥': { bg: 'linear-gradient(180deg, #c1282d 0%, #8f191d 100%)', border: '#df4d52' },
  '♦': { bg: 'linear-gradient(180deg, #1f62c4 0%, #15458d 100%)', border: '#4888e8' },
  '♠': { bg: 'linear-gradient(180deg, #2c3340 0%, #181d25 100%)', border: '#4e596b' },
};

function PokerChipIcon({ color = '#f59e0b', size = 15 }: { color?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0 drop-shadow">
      <circle cx="12" cy="12" r="10.5" fill={color} stroke="#0b0f14" strokeWidth="1.5" />
      <circle
        cx="12"
        cy="12"
        r="8"
        fill="none"
        stroke="#fefce8"
        strokeWidth="2.1"
        strokeDasharray="3 3.3"
        opacity="0.9"
      />
      <circle cx="12" cy="12" r="4.8" fill="#0b0f14" opacity="0.32" />
      <circle cx="12" cy="12" r="3.2" fill="#fefce8" opacity="0.92" />
    </svg>
  );
}

function ChipStack({ amount, tone = 'gold' }: { amount: number; tone?: 'gold' | 'red' | 'slate' }) {
  const color = tone === 'red' ? '#dc2626' : tone === 'slate' ? '#64748b' : '#d97706';
  const formatted = Number.isInteger(amount) ? String(amount) : amount.toFixed(1).replace(/\.0$/, '');
  return (
    <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/75 border border-white/12 shadow-md">
      <PokerChipIcon color={color} size={14} />
      <span className="text-[11px] font-bold text-slate-100 font-mono-num leading-none">
        {formatted}
      </span>
    </div>
  );
}

function VillainCardBacks() {
  return (
    <div className="flex items-center -space-x-1.5 mb-1">
      {[0, 1].map((i) => (
        <div
          key={i}
          className={`w-5 h-7 rounded-[4px] border border-amber-400/40 bg-gradient-to-br from-zinc-800 to-zinc-950 shadow-md relative overflow-hidden ${
            i === 0 ? '-rotate-6' : 'rotate-6'
          }`}
        >
          <div className="absolute inset-1 rounded-[2px] border border-amber-400/25" />
        </div>
      ))}
    </div>
  );
}

function HoleCard({ card }: { card: Card }) {
  const st = CARD_STYLES[card.suit] ?? CARD_STYLES['♠'];
  return (
    <div
      style={{ background: st.bg, borderColor: st.border }}
      className="w-12 h-[66px] sm:w-16 sm:h-[88px] rounded-xl border-2 shadow-xl flex flex-col items-center justify-center gap-0.5 select-none text-white"
    >
      <div className="text-xl sm:text-[28px] font-bold leading-none tracking-tight drop-shadow">
        {card.rank}
      </div>
      <div className="text-xl sm:text-[26px] leading-none drop-shadow">{card.suit}</div>
    </div>
  );
}

interface SeatData {
  pos: string;
  subLabel: string;
  isDealer: boolean;
  isHero: boolean;
  isVillain: boolean;
  isFolded: boolean;
  betBb: number;
  betTone: 'gold' | 'red' | 'slate';
}

function SeatBox({
  seat,
  chipPos,
}: {
  seat: SeatData;
  chipPos: 'bottom' | 'top' | 'left' | 'right';
}) {
  const boxStyle = seat.isHero
    ? 'bg-zinc-950 text-white border-emerald-400/80 ring-2 ring-emerald-500/25 shadow-[0_0_22px_rgba(16,185,129,0.25)]'
    : seat.isVillain
      ? 'bg-zinc-950/95 text-slate-100 border-amber-400/55 shadow-lg'
      : seat.isFolded
        ? 'bg-zinc-950/45 text-slate-500 border-white/8 opacity-50'
        : 'bg-zinc-950/80 text-slate-200 border-white/15';

  const chipEl = seat.betBb > 0 ? <ChipStack amount={seat.betBb} tone={seat.betTone} /> : null;

  return (
    <div className="relative flex flex-col items-center">
      {seat.isVillain && <VillainCardBacks />}

      {chipPos === 'top' && chipEl && <div className="mb-1.5">{chipEl}</div>}

      <div className="flex items-center gap-1.5">
        {chipPos === 'left' && chipEl}

        <div
          className={`px-3 py-1.5 rounded-xl border text-center min-w-[70px] sm:min-w-[82px] transition ${boxStyle}`}
        >
          <div className="flex items-center justify-center gap-1.5 text-xs font-bold leading-tight">
            <span>{seat.pos}</span>
            {seat.isHero && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
            )}
            {seat.isDealer && (
              <span className="w-4 h-4 rounded-full bg-amber-400 text-zinc-950 text-[10px] font-black inline-flex items-center justify-center shadow-sm">
                D
              </span>
            )}
          </div>
          <div
            className={`text-[11px] font-semibold mt-0.5 font-mono-num ${
              seat.isHero
                ? 'text-emerald-300'
                : seat.isVillain
                  ? 'text-amber-300'
                  : 'text-slate-400'
            }`}
          >
            {seat.subLabel}
          </div>
        </div>

        {chipPos === 'right' && chipEl}
      </div>

      {chipPos === 'bottom' && chipEl && <div className="mt-1.5">{chipEl}</div>}
    </div>
  );
}

export const PokerTable: React.FC<PokerTableProps> = ({ spot, rngMode }) => {
  const positions: string[] =
    spot.format === 'cash' && POSITIONS_6MAX.includes(spot.heroPos as (typeof POSITIONS_6MAX)[number])
      ? [...POSITIONS_6MAX]
      : [...POSITIONS_8MAX];

  const heroIdx = Math.max(0, positions.indexOf(spot.heroPos));
  const rotated = positions.map((_, i) => positions[(heroIdx + i) % positions.length]);

  const openSize = spot.stackBb <= 20 ? 2 : 2.3;
  const threeBetSize = spot.stackBb <= 20 ? 6 : spot.stackBb <= 30 ? 6.5 : 7.5;
  const fourBetSize = spot.stackBb <= 30 ? spot.stackBb : 19.5;
  const vsJam = isVsJamChart(spot.chart);

  const seats: SeatData[] = rotated.map((pos) => {
    const isHero = pos === spot.heroPos;
    const isVillain = pos === spot.villainPos;
    const isDealer = pos === 'BTN';
    const posIdx = positions.indexOf(pos);
    const heroPosIdx = positions.indexOf(spot.heroPos);

    let betBb = 0;
    let betTone: 'gold' | 'red' | 'slate' = 'gold';
    let isFolded = false;

    if (pos === 'SB') {
      betBb = 0.5;
      betTone = 'slate';
    } else if (pos === 'BB') {
      betBb = 1;
      betTone = 'slate';
    }

    if (spot.scenario === 'RFI') {
      if (!isHero && posIdx < heroPosIdx) isFolded = true;
    } else if (spot.scenario === 'VS_RFI') {
      if (isVillain) {
        betBb = openSize;
        betTone = 'red';
      } else if (!isHero && posIdx < heroPosIdx) {
        isFolded = true;
      }
    } else if (spot.scenario === 'VS_3BET') {
      if (isHero) {
        betBb = openSize;
        betTone = 'gold';
      } else if (isVillain) {
        betBb = vsJam ? spot.stackBb : threeBetSize;
        betTone = 'red';
      } else {
        isFolded = true;
      }
    } else if (spot.scenario === 'VS_4BET') {
      if (isHero) {
        betBb = threeBetSize;
        betTone = 'gold';
      } else if (isVillain) {
        betBb = vsJam ? spot.stackBb : fourBetSize;
        betTone = 'red';
      } else {
        isFolded = true;
      }
    } else if (spot.scenario === 'VS_ISO') {
      if (isHero) {
        betBb = 1;
        betTone = 'gold';
      } else if (isVillain) {
        betBb = 3;
        betTone = 'red';
      } else {
        isFolded = true;
      }
    }

    const remaining = Math.max(0, Math.round((spot.stackBb - betBb) * 10) / 10);
    const subLabel = isFolded
      ? 'FOLD'
      : isHero || isVillain
        ? `${remaining}bb`
        : `${spot.stackBb}bb`;

    return {
      pos,
      subLabel,
      isDealer,
      isHero,
      isVillain,
      isFolded,
      betBb,
      betTone,
    };
  });

  const isSix = seats.length === 6;
  const topSeats = isSix ? [seats[2], seats[3], seats[4]] : [seats[3], seats[4], seats[5]];
  const leftSeats = isSix ? [seats[1]] : [seats[2], seats[1]];
  const rightSeats = isSix ? [seats[5]] : [seats[6], seats[7]];

  return (
    <div className="relative w-full py-1 sm:py-2 px-0.5 sm:px-1" dir="ltr">
      <div className="table-rail rounded-[84px] sm:rounded-[128px] p-2.5 sm:p-4 max-w-2xl mx-auto">
        <div className="felt-surface rounded-[74px] sm:rounded-[112px] relative min-h-[232px] sm:min-h-[310px] flex flex-col justify-between p-3 sm:p-5">
          {/* Top Seats */}
          <div className="grid grid-cols-3 gap-2 items-start">
            {topSeats.map((s) => (
              <div key={s.pos} className="flex justify-center">
                <SeatBox seat={s} chipPos="bottom" />
              </div>
            ))}
          </div>

          {/* Middle Row */}
          <div className="grid grid-cols-12 items-center gap-1 my-2">
            <div className="col-span-3 flex flex-col gap-3 items-start">
              {leftSeats.map((s) => (
                <SeatBox key={s.pos} seat={s} chipPos="right" />
              ))}
            </div>

            {/* Center Pot + Effective Stack */}
            <div className="col-span-6 flex flex-col items-center justify-center text-center space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-black/55 border border-emerald-400/20 text-xs font-semibold text-slate-100 font-mono-num shadow-inner">
                <PokerChipIcon color="#f59e0b" size={14} />
                <span className="text-slate-400">POT</span>
                <span className="text-amber-300 font-bold">{spot.potBb}bb</span>
              </div>

              <div className="text-xs font-semibold tracking-wide text-emerald-100/75" dir="rtl">
                {spot.format === 'tournament' ? 'טורניר 8-Max' : 'קאש 6-Max'} ·{' '}
                <span className="ltr font-mono-num text-emerald-200">{spot.stackBb}bb</span>
              </div>

              {rngMode && (
                <div className="px-2.5 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-400/35 text-xs font-semibold text-indigo-200 font-mono-num">
                  RNG <span className="font-bold ml-0.5">{spot.rngRoll}</span>
                </div>
              )}
            </div>

            <div className="col-span-3 flex flex-col gap-3 items-end">
              {rightSeats.map((s) => (
                <SeatBox key={s.pos} seat={s} chipPos="left" />
              ))}
            </div>
          </div>

          {/* Hero Seat (with chip above) + 4-Color Cards */}
          <div className="flex flex-col items-center justify-end gap-2.5">
            <SeatBox seat={seats[0]} chipPos="top" />
            <div className="flex items-center gap-2.5">
              <HoleCard card={spot.cards[0]} />
              <HoleCard card={spot.cards[1]} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
