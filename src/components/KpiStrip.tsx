import { ArrowDownRight, ArrowUpRight, Shield } from 'lucide-react';
import type { LevelStatus, OptionChainSnapshot, PcrBias } from '../types/market';
import {
  formatCompactOI,
  formatGex,
  formatINR,
  formatNumber,
  formatSigned,
} from '../utils/aocMath';

interface KpiStripProps {
  snapshot: OptionChainSnapshot;
  onSelectStrike?: (strike: number) => void;
}

function pcrBadgeClass(bias: PcrBias): string {
  switch (bias) {
    case 'Bullish':
      return 'border-green-600/35 bg-green-600/15 text-green-700 dark:text-green-400';
    case 'Slightly Bullish':
      return 'border-green-600/25 bg-green-600/10 text-green-700 dark:text-green-300';
    case 'Neutral':
      return 'border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-300';
    case 'Slightly Bearish':
      return 'border-red-600/25 bg-red-600/10 text-red-700 dark:text-red-300';
    case 'Bearish':
      return 'border-red-600/35 bg-red-600/15 text-red-700 dark:text-red-400';
  }
}

function levelStatusClass(status: LevelStatus): string {
  if (status === 'Strong') {
    return 'border-aoc-border bg-aoc-surface2 text-aoc-text';
  }
  return 'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300';
}

function sentimentTextClass(score: number): string {
  if (score >= 58) return 'text-green-700 dark:text-green-400';
  if (score >= 43) return 'text-amber-700 dark:text-amber-300';
  return 'text-red-700 dark:text-red-400';
}

const CARD_BASE =
  'flex min-w-0 flex-col justify-between rounded-xl border border-aoc-border bg-aoc-surface px-3 py-2.5 shadow-sm transition-colors';

export function KpiStrip({ snapshot, onSelectStrike }: KpiStripProps) {
  const { summary } = snapshot;
  const isSpotUp = summary.spotChange >= 0;
  const maxPainDiff = summary.maxPain - summary.spot;

  // Semi-circle SVG gauge math (r = 34, half-circle circumference = pi * r)
  const clampedScore = Math.max(0, Math.min(100, summary.sentimentScore));
  const arcLength = Math.PI * 34;
  const dashOffset = arcLength * (1 - clampedScore / 100);

  return (
    <section
      aria-label="Key Market Metrics"
      className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7"
    >
      {/* 1. Spot Price */}
      <div className={`${CARD_BASE} border-l-2 border-l-aoc-gold`}>
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-aoc-muted">
            Spot Price
          </span>
          <span className="inline-flex items-center gap-0.5 rounded border border-aoc-gold/35 bg-aoc-gold/15 px-1.5 py-0.5 text-[9px] font-bold text-aoc-gold">
            {isSpotUp ? (
              <ArrowUpRight className="h-2.5 w-2.5" />
            ) : (
              <ArrowDownRight className="h-2.5 w-2.5" />
            )}
            LIVE
          </span>
        </div>
        <div className="font-num mt-1 truncate text-base font-bold text-aoc-text">
          {formatINR(summary.spot)}
        </div>
        <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
          <span
            className={`font-num truncate font-semibold ${
              isSpotUp
                ? 'text-green-700 dark:text-green-400'
                : 'text-red-700 dark:text-red-400'
            }`}
          >
            {formatSigned(summary.spotChange)} ({formatSigned(summary.spotChangePct, 2, '%')})
          </span>
          {summary.hasFutureData && (
            <span className="font-num hidden shrink-0 text-aoc-muted sm:inline">
              F-S {formatSigned(summary.futureBasis, 1)}
            </span>
          )}
        </div>
      </div>

      {/* 2. PCR (OI) */}
      <div className={CARD_BASE}>
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-aoc-muted">
            PCR (OI)
          </span>
          <span
            className={`truncate rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${pcrBadgeClass(summary.pcrBias)}`}
          >
            {summary.pcrBias}
          </span>
        </div>
        <div className="font-num mt-1 text-base font-bold text-aoc-text">
          {summary.pcrOi.toFixed(2)}
        </div>
        <div className="mt-1 flex items-center justify-between text-[10px] text-aoc-muted">
          <span>PCR Chg OI</span>
          <span
            className={`font-num font-semibold ${
              summary.pcrChgOi >= 1
                ? 'text-green-700 dark:text-green-400'
                : summary.pcrChgOi < 0
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-aoc-text'
            }`}
          >
            {summary.pcrChgOi.toFixed(2)}
          </span>
        </div>
      </div>

      {/* 3. Max Pain */}
      <button
        type="button"
        onClick={() => onSelectStrike?.(summary.maxPain)}
        className={`${CARD_BASE} text-left hover:border-aoc-gold/60 focus:outline-none focus:ring-2 focus:ring-aoc-gold/30`}
        title="Click to inspect Max Pain strike"
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-aoc-muted">
            Max Pain
          </span>
          <span className="rounded border border-aoc-gold/30 bg-aoc-gold/10 px-1.5 py-0.5 text-[9px] font-bold text-aoc-gold">
            Expiry
          </span>
        </div>
        <div className="font-num mt-1 text-base font-bold text-aoc-text">
          {formatNumber(summary.maxPain, 0)}
        </div>
        <div className="font-num mt-1 text-[10px] text-aoc-muted">
          {formatSigned(maxPainDiff, 1)} pts from spot
        </div>
      </button>

      {/* 4. ATM IV & GEX */}
      <button
        type="button"
        onClick={() => onSelectStrike?.(summary.atmStrike)}
        className={`${CARD_BASE} text-left hover:border-aoc-gold/60 focus:outline-none focus:ring-2 focus:ring-aoc-gold/30`}
        title="Click to inspect ATM strike"
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-aoc-muted">
            ATM IV
          </span>
          <span className="font-num rounded border border-aoc-border bg-aoc-surface2 px-1.5 py-0.5 text-[9px] font-bold text-aoc-text">
            {formatNumber(summary.atmStrike, 0)}
          </span>
        </div>
        <div className="font-num mt-1 text-base font-bold text-aoc-text">
          {summary.atmIv.toFixed(2)}%
        </div>
        <div className="mt-1 flex items-center justify-between gap-1 text-[10px] text-aoc-muted">
          <span>GEX</span>
          <span
            className={`font-num truncate font-semibold ${
              summary.gex >= 0
                ? 'text-green-700 dark:text-green-400'
                : 'text-red-700 dark:text-red-400'
            }`}
          >
            {formatGex(summary.gex)}
          </span>
        </div>
      </button>

      {/* 5. Support Level (S1) — Forest Green */}
      <button
        type="button"
        onClick={() => onSelectStrike?.(summary.support.strike)}
        className={`${CARD_BASE} border-l-2 border-l-[#15803d] text-left hover:border-[#16a34a]/70 focus:outline-none focus:ring-2 focus:ring-green-600/30 dark:border-l-[#16a34a]`}
        title="Click to inspect primary Support strike (S1)"
      >
        <div className="flex items-center justify-between gap-1">
          <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-green-700 dark:text-green-400">
            <Shield className="h-3 w-3" />
            Support
          </span>
          <span
            className={`rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wide ${levelStatusClass(summary.support.status)}`}
          >
            {summary.support.status}
          </span>
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-1">
          <span className="font-num text-base font-bold text-green-800 dark:text-green-300">
            {formatNumber(summary.support.strike, 0)}
          </span>
          <span className="font-num text-[10px] font-semibold text-aoc-muted">
            {formatCompactOI(summary.support.primaryValue)}
          </span>
        </div>
        <div className="font-num mt-1 flex items-center justify-between gap-1 text-[10px] text-aoc-muted">
          <span>S2 {formatNumber(summary.support.secondaryStrike, 0)}</span>
          <span className="font-semibold text-green-700 dark:text-green-400">
            {summary.support.strengthPct.toFixed(1)}%
          </span>
        </div>
      </button>

      {/* 6. Resistance Level (R1) — Deep Crimson */}
      <button
        type="button"
        onClick={() => onSelectStrike?.(summary.resistance.strike)}
        className={`${CARD_BASE} border-l-2 border-l-[#b91c1c] text-left hover:border-[#dc2626]/70 focus:outline-none focus:ring-2 focus:ring-red-600/30 dark:border-l-[#dc2626]`}
        title="Click to inspect primary Resistance strike (R1)"
      >
        <div className="flex items-center justify-between gap-1">
          <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
            <Shield className="h-3 w-3" />
            Resistance
          </span>
          <span
            className={`rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wide ${levelStatusClass(summary.resistance.status)}`}
          >
            {summary.resistance.status}
          </span>
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-1">
          <span className="font-num text-base font-bold text-red-800 dark:text-red-300">
            {formatNumber(summary.resistance.strike, 0)}
          </span>
          <span className="font-num text-[10px] font-semibold text-aoc-muted">
            {formatCompactOI(summary.resistance.primaryValue)}
          </span>
        </div>
        <div className="font-num mt-1 flex items-center justify-between gap-1 text-[10px] text-aoc-muted">
          <span>R2 {formatNumber(summary.resistance.secondaryStrike, 0)}</span>
          <span className="font-semibold text-red-700 dark:text-red-400">
            {summary.resistance.strengthPct.toFixed(1)}%
          </span>
        </div>
      </button>

      {/* 7. Market Mood Semi-Circular Gauge */}
      <div className={`${CARD_BASE} col-span-2 sm:col-span-1`}>
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-aoc-muted">
            Market Mood
          </span>
          <span className={`font-num text-[10px] font-bold ${sentimentTextClass(clampedScore)}`}>
            {clampedScore}/100
          </span>
        </div>
        <div className="mt-0.5 flex items-center gap-2">
          <svg
            viewBox="0 0 84 48"
            className="h-11 w-[74px] shrink-0"
            role="img"
            aria-label={`Market mood gauge ${clampedScore} out of 100`}
          >
            <defs>
              <linearGradient id="aocMoodGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#dc2626" />
                <stop offset="50%" stopColor="#eab308" />
                <stop offset="100%" stopColor="#16a34a" />
              </linearGradient>
            </defs>
            <path
              d="M 8 42 A 34 34 0 0 1 76 42"
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              strokeLinecap="round"
              className="text-aoc-border"
            />
            <path
              d="M 8 42 A 34 34 0 0 1 76 42"
              fill="none"
              stroke="url(#aocMoodGrad)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={arcLength}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 500ms ease' }}
            />
            <text
              x="42"
              y="39"
              textAnchor="middle"
              className="font-num fill-aoc-text text-[15px] font-bold"
            >
              {clampedScore}
            </text>
          </svg>
          <div className="min-w-0">
            <div className={`truncate text-xs font-bold ${sentimentTextClass(clampedScore)}`}>
              {summary.sentimentLabel}
            </div>
            <div className="text-[10px] text-aoc-muted">PCR · Flow · Spot</div>
          </div>
        </div>
      </div>
    </section>
  );
}
