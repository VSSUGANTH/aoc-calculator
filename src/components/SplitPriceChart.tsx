import { useMemo } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type { OptionChainSnapshot, PriceBar } from '../types/market';
import { formatCompactOI, formatINR, formatNumber, formatSigned } from '../utils/aocMath';

interface SplitPriceChartProps {
  snapshot: OptionChainSnapshot;
  theme: 'dark' | 'light';
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: PriceBar }>;
}

function PriceBarTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const bar = payload[0].payload;
  const isBull = bar.close >= bar.open;

  return (
    <div className="rounded-lg border border-aoc-border bg-aoc-surface px-3 py-2 text-[11px] shadow-lg">
      <div className="font-num mb-1 flex items-center justify-between gap-4 border-b border-aoc-border pb-1 font-bold text-aoc-text">
        <span>{bar.time}</span>
        <span className={isBull ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}>
          {formatINR(bar.close, 2)}
        </span>
      </div>
      <div className="font-num grid grid-cols-2 gap-x-4 gap-y-0.5 text-[10px]">
        <span className="text-aoc-muted">Open</span>
        <span className="text-right font-medium text-aoc-text">{formatNumber(bar.open, 2)}</span>
        <span className="text-aoc-muted">High</span>
        <span className="text-right font-medium text-green-700 dark:text-green-400">
          {formatNumber(bar.high, 2)}
        </span>
        <span className="text-aoc-muted">Low</span>
        <span className="text-right font-medium text-red-700 dark:text-red-400">
          {formatNumber(bar.low, 2)}
        </span>
        <span className="text-aoc-muted">Close</span>
        <span className="text-right font-semibold text-aoc-text">{formatNumber(bar.close, 2)}</span>
        <span className="text-aoc-muted">Vol</span>
        <span className="text-right font-medium text-aoc-gold">{formatCompactOI(bar.volume)}</span>
      </div>
    </div>
  );
}

export function SplitPriceChart({ snapshot, theme }: SplitPriceChartProps) {
  const { config, summary } = snapshot;
  const isDark = theme === 'dark';
  const isUp = summary.spotChange >= 0;

  const { yDomain, maxVol } = useMemo(() => {
    const prices: number[] = [
      summary.spot,
      summary.support.strike,
      summary.resistance.strike,
      summary.maxPain,
    ];
    let peakVol = 1;
    for (const bar of summary.priceHistory) {
      prices.push(bar.low, bar.high);
      if (bar.volume > peakVol) peakVol = bar.volume;
    }
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    const pad = Math.max((maxP - minP) * 0.08, config.step * 0.5);
    return {
      yDomain: [Math.floor(minP - pad), Math.ceil(maxP + pad)] as [number, number],
      maxVol: peakVol,
    };
  }, [summary.priceHistory, summary.spot, summary.support.strike, summary.resistance.strike, summary.maxPain, config.step]);

  const gridStroke = isDark ? 'rgba(217, 166, 74, 0.12)' : 'rgba(120, 113, 108, 0.18)';
  const tickColor = isDark ? '#A8A298' : '#78716C';
  const lineColor = isUp ? '#16a34a' : '#dc2626';
  const goldColor = isDark ? '#D9A64A' : '#B47814';

  const recentShifts = summary.shiftEvents.slice(-4);

  return (
    <section
      aria-label="Split screen intraday price chart"
      className="flex h-full min-h-[420px] flex-col overflow-hidden rounded-xl border border-aoc-border bg-aoc-surface shadow-sm"
    >
      {/* Header */}
      <div className="border-b border-aoc-border bg-aoc-surface2/70 px-3.5 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-aoc-gold" />
              <span className="text-xs font-bold text-aoc-text">{config.label}</span>
              <span className="rounded border border-aoc-gold/30 bg-aoc-gold/10 px-1 py-0.5 text-[9px] font-bold text-aoc-gold">
                {config.exchange}
              </span>
            </div>
            <div className="font-num mt-1 flex items-baseline gap-2">
              <span className="text-lg font-extrabold text-aoc-text">
                {formatINR(summary.spot, 2)}
              </span>
              <span
                className={`inline-flex items-center text-[11px] font-bold ${
                  isUp ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'
                }`}
              >
                {isUp ? (
                  <ArrowUpRight className="h-3 w-3" />
                ) : (
                  <ArrowDownRight className="h-3 w-3" />
                )}
                {formatSigned(summary.spotChangePct, 2, '%')}
              </span>
            </div>
          </div>

          {summary.hasFutureData && (
            <div className="font-num text-right text-[10px]">
              <div className="text-aoc-muted">F {formatNumber(summary.futurePrice, 1)}</div>
              <div
                className={`font-semibold ${
                  summary.futureBasis >= 0
                    ? 'text-green-700 dark:text-green-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                F-S {formatSigned(summary.futureBasis, 1)}
              </div>
            </div>
          )}
        </div>

        {/* Key Level Legend Pills */}
        <div className="font-num mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
          <span className="rounded border border-green-600/35 bg-green-600/10 px-1.5 py-0.5 text-green-700 dark:text-green-400">
            S {formatNumber(summary.support.strike, 0)}
          </span>
          <span className="rounded border border-red-600/35 bg-red-600/10 px-1.5 py-0.5 text-red-700 dark:text-red-400">
            R {formatNumber(summary.resistance.strike, 0)}
          </span>
          <span className="rounded border border-aoc-gold/40 bg-aoc-gold/10 px-1.5 py-0.5 text-aoc-gold">
            Spot {formatNumber(summary.spot, 0)}
          </span>
          <span className="rounded border border-violet-500/35 bg-violet-500/10 px-1.5 py-0.5 text-violet-700 dark:text-violet-300">
            MP {formatNumber(summary.maxPain, 0)}
          </span>
        </div>

        {/* Shift Pill Chips */}
        {recentShifts.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1">
            {recentShifts.map((ev, i) => (
              <span
                key={`${ev.tag}-${ev.time}-${i}`}
                className={`font-num rounded-full border px-2 py-0.5 text-[9px] font-bold ${
                  ev.side === 'S'
                    ? 'border-green-600/35 bg-green-600/15 text-green-800 dark:text-green-300'
                    : 'border-red-600/35 bg-red-600/15 text-red-800 dark:text-red-300'
                }`}
              >
                {ev.tag} {formatNumber(ev.fromStrike, 0)}→{formatNumber(ev.toStrike, 0)} @{ev.time}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Chart Area */}
      <div className="aoc-grid-bg relative flex-1 p-2 sm:p-3">
        {summary.priceHistory.length === 0 ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center px-4 text-center">
            <Activity className="h-6 w-6 text-aoc-muted/70" />
            <p className="mt-2 text-xs font-semibold text-aoc-text">
              No intraday 1-min candles returned by Upstox yet
            </p>
            <p className="mt-1 max-w-xs text-[11px] text-aoc-muted">
              Intraday candles may be unavailable pre-market, on holidays, or outside active trading hours.
            </p>
          </div>
        ) : (
          <div className="h-full min-h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={summary.priceHistory}
                margin={{ top: 10, right: 44, left: 0, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="aocSplitAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={lineColor} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={lineColor} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="time"
                  tick={{ fill: tickColor, fontSize: 10 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                  minTickGap={22}
                />
                <YAxis
                  yAxisId="price"
                  orientation="right"
                  domain={yDomain}
                  tickFormatter={(v: number) => formatNumber(v, 0)}
                  tick={{ fill: tickColor, fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <YAxis
                  yAxisId="vol"
                  orientation="left"
                  domain={[0, maxVol * 4.5]}
                  hide
                />
                <Tooltip content={<PriceBarTooltip />} />

                <Bar
                  yAxisId="vol"
                  dataKey="volume"
                  fill={isDark ? 'rgba(217, 166, 74, 0.22)' : 'rgba(180, 120, 20, 0.16)'}
                  radius={[2, 2, 0, 0]}
                  isAnimationActive={false}
                />

                <ReferenceLine
                  yAxisId="price"
                  y={summary.resistance.strike}
                  stroke="#dc2626"
                  strokeDasharray="4 3"
                  strokeWidth={1.3}
                  label={{
                    value: `R ${formatNumber(summary.resistance.strike, 0)}`,
                    position: 'insideTopLeft',
                    fill: '#dc2626',
                    fontSize: 10,
                    fontWeight: 700,
                  }}
                />
                <ReferenceLine
                  yAxisId="price"
                  y={summary.support.strike}
                  stroke="#16a34a"
                  strokeDasharray="4 3"
                  strokeWidth={1.3}
                  label={{
                    value: `S ${formatNumber(summary.support.strike, 0)}`,
                    position: 'insideBottomLeft',
                    fill: '#16a34a',
                    fontSize: 10,
                    fontWeight: 700,
                  }}
                />
                <ReferenceLine
                  yAxisId="price"
                  y={summary.maxPain}
                  stroke="#8b5cf6"
                  strokeDasharray="2 4"
                  strokeWidth={1.1}
                  label={{
                    value: `MP ${formatNumber(summary.maxPain, 0)}`,
                    position: 'insideBottomRight',
                    fill: '#8b5cf6',
                    fontSize: 9,
                    fontWeight: 600,
                  }}
                />
                <ReferenceLine
                  yAxisId="price"
                  y={summary.spot}
                  stroke={goldColor}
                  strokeDasharray="3 3"
                  strokeWidth={1.4}
                />

                <Area
                  yAxisId="price"
                  type="monotone"
                  dataKey="close"
                  stroke={lineColor}
                  strokeWidth={2}
                  fill="url(#aocSplitAreaGrad)"
                  dot={false}
                  activeDot={{ r: 4, fill: goldColor, stroke: isDark ? '#12110F' : '#FFFFFF', strokeWidth: 1.5 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}
