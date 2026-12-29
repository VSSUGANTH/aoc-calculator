import { Fragment, useCallback, useEffect, useMemo, useRef } from 'react';
import { Crosshair } from 'lucide-react';
import type {
  FlashDir,
  HeatTier,
  OptionChainSnapshot,
  OptionRow,
  ShiftEvent,
} from '../types/market';
import { formatCompactOI, formatNumber, formatSigned } from '../utils/aocMath';

export type StrikeRange = 5 | 10 | 15 | 'all';
export type BarMetric = 'oi' | 'vol' | 'chgOi';

interface OptionChainTableProps {
  snapshot: OptionChainSnapshot;
  strikeRange: StrikeRange;
  barMetric: BarMetric;
  selectedStrike: number | null;
  onStrikeRangeChange: (range: StrikeRange) => void;
  onBarMetricChange: (metric: BarMetric) => void;
  onSelectStrike: (strike: number) => void;
}

const STRIKE_RANGE_OPTIONS: { value: StrikeRange; label: string }[] = [
  { value: 5, label: '±5' },
  { value: 10, label: '±10' },
  { value: 15, label: '±15' },
  { value: 'all', label: 'All' },
];

const BAR_METRIC_OPTIONS: { value: BarMetric; label: string }[] = [
  { value: 'oi', label: 'OI' },
  { value: 'vol', label: 'Vol' },
  { value: 'chgOi', label: 'Chg OI' },
];

function FlashOverlay({
  dir,
  seq,
  cellId,
  subtle = false,
}: {
  dir: FlashDir;
  seq: number;
  cellId: string;
  subtle?: boolean;
}) {
  if (dir === 'none') return null;
  return (
    <span
      key={`${cellId}-${seq}`}
      className={`pointer-events-none absolute inset-0 ${subtle ? 'opacity-50' : ''} ${
        dir === 'up' ? 'flash-up' : 'flash-down'
      }`}
      aria-hidden="true"
    />
  );
}

function getHeatClass(tier: HeatTier, side: 'call' | 'put'): string {
  if (tier === 'highest') {
    return side === 'call' ? 'aoc-heat-call-highest' : 'aoc-heat-put-highest';
  }
  if (tier === 'second') return 'aoc-heat-second';
  if (tier === 'near75') return 'aoc-heat-near75';
  return '';
}

function getBarWidthPct(value: number, maxVal: number): number {
  if (maxVal <= 0 || value === 0) return 0;
  return Math.min(100, Math.max(2, (Math.abs(value) / maxVal) * 100));
}

function formatShiftPill(event: ShiftEvent): string {
  return `${event.tag} ${formatNumber(event.fromStrike, 0)} → ${formatNumber(event.toStrike, 0)} @${event.time}`;
}

export function OptionChainTable({
  snapshot,
  strikeRange,
  barMetric,
  selectedStrike,
  onStrikeRangeChange,
  onBarMetricChange,
  onSelectStrike,
}: OptionChainTableProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const dividerRowRef = useRef<HTMLTableRowElement | null>(null);
  const hasAutoCenteredRef = useRef<string>('');

  const { rows, summary, symbol, expiry } = snapshot;

  const visibleRows = useMemo<OptionRow[]>(() => {
    if (strikeRange === 'all') return rows;
    const atmIdx = rows.findIndex((r) => r.isATM);
    if (atmIdx === -1) return rows;
    const start = Math.max(0, atmIdx - strikeRange);
    const end = Math.min(rows.length, atmIdx + strikeRange + 1);
    return rows.slice(start, end);
  }, [rows, strikeRange]);

  // Index of the row *after which* to insert the cobalt Spot/Future divider.
  // -1 means insert before the very first visible row.
  const dividerAfterIndex = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < visibleRows.length; i++) {
      if (visibleRows[i].strike <= summary.spot) {
        idx = i;
      }
    }
    return idx;
  }, [visibleRows, summary.spot]);

  const latestShifts = useMemo(() => {
    let supportShift: ShiftEvent | null = null;
    let resistanceShift: ShiftEvent | null = null;
    for (let i = summary.shiftEvents.length - 1; i >= 0; i--) {
      const ev = summary.shiftEvents[i];
      if (!supportShift && ev.side === 'S') supportShift = ev;
      if (!resistanceShift && ev.side === 'R') resistanceShift = ev;
      if (supportShift && resistanceShift) break;
    }
    return { supportShift, resistanceShift };
  }, [summary.shiftEvents]);

  const maxMetrics = useMemo(() => {
    let maxOi = 1;
    let maxVol = 1;
    let maxChgOi = 1;
    for (const r of visibleRows) {
      if (r.call.oi > maxOi) maxOi = r.call.oi;
      if (r.put.oi > maxOi) maxOi = r.put.oi;
      if (r.call.volume > maxVol) maxVol = r.call.volume;
      if (r.put.volume > maxVol) maxVol = r.put.volume;
      const absCallChg = Math.abs(r.call.chgOi);
      const absPutChg = Math.abs(r.put.chgOi);
      if (absCallChg > maxChgOi) maxChgOi = absCallChg;
      if (absPutChg > maxChgOi) maxChgOi = absPutChg;
    }
    return { maxOi, maxVol, maxChgOi };
  }, [visibleRows]);

  const totals = useMemo(() => {
    let callOi = 0;
    let callChgOi = 0;
    let callVol = 0;
    let putOi = 0;
    let putChgOi = 0;
    let putVol = 0;
    for (const r of rows) {
      callOi += r.call.oi;
      callChgOi += r.call.chgOi;
      callVol += r.call.volume;
      putOi += r.put.oi;
      putChgOi += r.put.chgOi;
      putVol += r.put.volume;
    }
    const oiSum = Math.max(callOi + putOi, 1);
    return {
      callOi,
      callChgOi,
      callVol,
      putOi,
      putChgOi,
      putVol,
      callOiSharePct: (callOi / oiSum) * 100,
      putOiSharePct: (putOi / oiSum) * 100,
    };
  }, [rows]);

  const centerOnAtm = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const container = scrollContainerRef.current;
    const dividerRow = dividerRowRef.current;
    if (!container || !dividerRow) return;
    const targetTop =
      dividerRow.offsetTop - container.clientHeight / 2 + dividerRow.offsetHeight / 2;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior,
    });
  }, []);

  useEffect(() => {
    const contextKey = `${symbol}:${expiry}`;
    if (hasAutoCenteredRef.current !== contextKey && dividerRowRef.current) {
      hasAutoCenteredRef.current = contextKey;
      const raf = requestAnimationFrame(() => centerOnAtm('auto'));
      return () => cancelAnimationFrame(raf);
    }
    return undefined;
  }, [symbol, expiry, centerOnAtm]);

  const getChgOiTextColor = (value: number, tier: HeatTier): string => {
    if (tier !== 'none') return '';
    if (value > 0) return 'text-green-700 dark:text-green-400';
    if (value < 0) return 'text-red-700 dark:text-red-400';
    return 'text-aoc-muted';
  };

  const renderSpotDividerRow = () => (
    <tr ref={dividerRowRef} className="select-none">
      <td
        colSpan={13}
        className="border-y-2 border-[#2563eb]/70 bg-[#1d4ed8]/10 px-2 py-1.5 dark:bg-[#1e3a8a]/35"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Support Shift Event (SFB/SFT) */}
          <div className="min-w-[140px] flex-1">
            {latestShifts.supportShift ? (
              <span className="font-num inline-flex items-center gap-1 rounded-full border border-green-600/40 bg-[#15803d]/15 px-2 py-0.5 text-[10px] font-bold text-green-800 dark:bg-[#16a34a]/20 dark:text-green-300">
                <span className="h-1.5 w-1.5 rounded-full bg-green-600 dark:bg-green-400" />
                {formatShiftPill(latestShifts.supportShift)}
              </span>
            ) : (
              <span className="font-num hidden text-[10px] font-medium text-aoc-muted sm:inline">
                S1 {formatNumber(summary.support.strike, 0)} ({summary.support.status})
              </span>
            )}
          </div>

          {/* Center: Cobalt Royal Blue Spot / Future Pill */}
          <div className="font-num inline-flex shrink-0 items-center gap-2 rounded-full bg-[#1d4ed8] px-3.5 py-1 text-[11px] font-bold tracking-tight text-white shadow-md ring-1 ring-blue-300/40 dark:bg-[#2563eb]">
            {summary.hasFutureData ? (
              <>
                <span>F {formatNumber(summary.futurePrice, 1)}</span>
                <span className="opacity-60">·</span>
                <span>Spot {formatNumber(summary.spot, 2)}</span>
                <span
                  className={`rounded px-1 py-0.5 text-[10px] font-bold ${
                    summary.spotChange >= 0
                      ? 'bg-green-500/25 text-green-100'
                      : 'bg-red-500/30 text-red-100'
                  }`}
                >
                  {formatSigned(summary.spotChange, 1)}
                </span>
                <span className="opacity-60">·</span>
                <span className="text-blue-100">F-S {formatSigned(summary.futureBasis, 1)}</span>
              </>
            ) : (
              <>
                <span>Spot {formatNumber(summary.spot, 2)}</span>
                <span
                  className={`rounded px-1 py-0.5 text-[10px] font-bold ${
                    summary.spotChange >= 0
                      ? 'bg-green-500/25 text-green-100'
                      : 'bg-red-500/30 text-red-100'
                  }`}
                >
                  {formatSigned(summary.spotChange, 1)}
                </span>
                {summary.prevClose > 0 && (
                  <>
                    <span className="opacity-60">·</span>
                    <span className="text-blue-100">
                      Prev Close {formatNumber(summary.prevClose, 2)}
                    </span>
                  </>
                )}
              </>
            )}
          </div>

          {/* Right: Resistance Shift Event (SFB/SFT) */}
          <div className="flex min-w-[140px] flex-1 justify-end">
            {latestShifts.resistanceShift ? (
              <span className="font-num inline-flex items-center gap-1 rounded-full border border-red-600/40 bg-[#b91c1c]/15 px-2 py-0.5 text-[10px] font-bold text-red-800 dark:bg-[#dc2626]/20 dark:text-red-300">
                <span className="h-1.5 w-1.5 rounded-full bg-red-600 dark:bg-red-400" />
                {formatShiftPill(latestShifts.resistanceShift)}
              </span>
            ) : (
              <span className="font-num hidden text-[10px] font-medium text-aoc-muted sm:inline">
                R1 {formatNumber(summary.resistance.strike, 0)} ({summary.resistance.status})
              </span>
            )}
          </div>
        </div>
      </td>
    </tr>
  );

  const isMetricActive = (metric: BarMetric) => barMetric === metric;

  return (
    <section
      aria-label="Option Chain Table"
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-aoc-border bg-aoc-surface shadow-sm"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-aoc-border bg-aoc-surface2/70 px-3 py-2">
        {/* Left Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Strike Window Filter */}
          <div className="flex items-center gap-0.5 rounded-lg border border-aoc-border bg-aoc-bg p-0.5">
            <span className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-aoc-muted">
              Strikes
            </span>
            {STRIKE_RANGE_OPTIONS.map((opt) => {
              const active = strikeRange === opt.value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => onStrikeRangeChange(opt.value)}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-aoc-surface text-aoc-gold shadow-sm ring-1 ring-aoc-border'
                      : 'text-aoc-muted hover:text-aoc-text'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Metric Emphasis Toggle */}
          <div className="flex items-center gap-0.5 rounded-lg border border-aoc-border bg-aoc-bg p-0.5">
            <span className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-aoc-muted">
              Focus
            </span>
            {BAR_METRIC_OPTIONS.map((opt) => {
              const active = barMetric === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onBarMetricChange(opt.value)}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-aoc-surface text-aoc-text shadow-sm ring-1 ring-aoc-border'
                      : 'text-aoc-muted hover:text-aoc-text'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Center on ATM Button */}
          <button
            type="button"
            onClick={() => centerOnAtm('smooth')}
            className="flex items-center gap-1 rounded-lg border border-[#2563eb]/45 bg-[#2563eb]/10 px-2.5 py-1 text-[11px] font-semibold text-[#1d4ed8] transition hover:bg-[#2563eb]/20 focus:outline-none focus:ring-2 focus:ring-[#2563eb]/40 dark:text-blue-300"
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>Center on ATM</span>
          </button>
        </div>

        {/* Right: Authentic AOC Colours Legend + Call/Put OI Split */}
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex flex-wrap items-center gap-2 text-[10px] font-medium text-aoc-muted"
            aria-label="Option chain colours"
          >
            <span className="hidden font-semibold text-aoc-text xl:inline">
              Option chain colours:
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="aoc-heat-call-highest h-2.5 w-2.5 rounded-sm" />
              100% Call (R)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="aoc-heat-put-highest h-2.5 w-2.5 rounded-sm" />
              100% Put (S)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="aoc-heat-second h-2.5 w-2.5 rounded-sm ring-1 ring-yellow-500/40" />
              2nd Highest
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="aoc-heat-near75 h-2.5 w-2.5 rounded-sm ring-1 ring-yellow-400/40" />
              ≥75% (WTT/WTB)
            </span>
          </div>

          <div className="hidden h-4 w-px bg-aoc-border sm:block" />

          {/* Call vs Put OI Split Dominance Bar */}
          <div className="flex min-w-[168px] items-center gap-1.5">
            <span className="font-num text-[10px] font-bold text-red-700 dark:text-red-400">
              C {totals.callOiSharePct.toFixed(0)}%
            </span>
            <div
              className="flex h-2 w-24 overflow-hidden rounded-full bg-aoc-border"
              title={`Total Call OI: ${formatCompactOI(totals.callOi)} · Total Put OI: ${formatCompactOI(totals.putOi)}`}
            >
              <div
                className="h-full bg-[#dc2626] transition-all duration-500"
                style={{ width: `${totals.callOiSharePct}%` }}
              />
              <div
                className="h-full bg-[#16a34a] transition-all duration-500"
                style={{ width: `${totals.putOiSharePct}%` }}
              />
            </div>
            <span className="font-num text-[10px] font-bold text-green-700 dark:text-green-400">
              P {totals.putOiSharePct.toFixed(0)}%
            </span>
          </div>
        </div>
      </div>

      {/* Scrollable Split Table */}
      <div
        ref={scrollContainerRef}
        className="aoc-grid-bg relative max-h-[calc(100vh-270px)] min-h-[430px] overflow-auto"
      >
        <table className="w-full min-w-[1060px] border-separate border-spacing-0 text-xs">
          <thead>
            {/* Group Header Row */}
            <tr>
              <th
                colSpan={6}
                className="sticky top-0 z-20 h-[29px] border-b border-r border-red-900/40 bg-[#991b1b] px-2 text-center text-[11px] font-extrabold uppercase tracking-[0.16em] text-white dark:bg-[#7f1d1d]"
              >
                Calls (CE) · Resistance
              </th>
              <th className="sticky top-0 z-20 h-[29px] w-[108px] border-b border-r border-aoc-border bg-[#d6cab2] px-2 text-center text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#3a2f1d] dark:bg-[#3a3123] dark:text-[#f2e4c9]">
                Strike
              </th>
              <th
                colSpan={6}
                className="sticky top-0 z-20 h-[29px] border-b border-green-900/40 bg-[#166534] px-2 text-center text-[11px] font-extrabold uppercase tracking-[0.16em] text-white dark:bg-[#14532d]"
              >
                Puts (PE) · Support
              </th>
            </tr>

            {/* Column Header Row */}
            <tr className="text-[10px] font-semibold uppercase tracking-wider text-aoc-muted">
              {/* Calls: Left -> Center */}
              <th className="sticky top-[29px] z-20 w-[82px] border-b border-r border-aoc-border bg-aoc-surface2 px-2 py-2 text-right">
                Rev LTP
              </th>
              <th className="sticky top-[29px] z-20 w-[82px] border-b border-r border-aoc-border bg-aoc-surface2 px-2 py-2 text-right">
                IV / Δ
              </th>
              <th
                className={`sticky top-[29px] z-20 w-[94px] border-b border-r border-aoc-border bg-aoc-surface2 px-2 py-2 text-right ${
                  isMetricActive('chgOi') ? 'text-red-700 dark:text-red-400' : ''
                }`}
              >
                OI Chg
              </th>
              <th
                className={`sticky top-[29px] z-20 w-[98px] border-b border-r border-aoc-border bg-aoc-surface2 px-2 py-2 text-right ${
                  isMetricActive('oi') ? 'text-red-700 dark:text-red-400' : ''
                }`}
              >
                OI
              </th>
              <th
                className={`sticky top-[29px] z-20 w-[94px] border-b border-r border-aoc-border bg-aoc-surface2 px-2 py-2 text-right ${
                  isMetricActive('vol') ? 'text-red-700 dark:text-red-400' : ''
                }`}
              >
                Volume
              </th>
              <th className="sticky top-[29px] z-20 w-[92px] border-b border-r border-aoc-border bg-aoc-surface2 px-2 py-2 text-right">
                LTP / TV
              </th>

              {/* Center Strike */}
              <th className="sticky top-[29px] z-20 w-[108px] border-b border-r border-aoc-border bg-[#e8dfd0] px-2 py-2 text-center text-[#3a2f1d] dark:bg-[#2c251b] dark:text-[#e6d5b8]">
                Strike / PCR
              </th>

              {/* Puts: Center -> Right */}
              <th className="sticky top-[29px] z-20 w-[92px] border-b border-r border-aoc-border bg-aoc-surface2 px-2 py-2 text-left">
                LTP / TV
              </th>
              <th
                className={`sticky top-[29px] z-20 w-[94px] border-b border-r border-aoc-border bg-aoc-surface2 px-2 py-2 text-left ${
                  isMetricActive('vol') ? 'text-green-700 dark:text-green-400' : ''
                }`}
              >
                Volume
              </th>
              <th
                className={`sticky top-[29px] z-20 w-[98px] border-b border-r border-aoc-border bg-aoc-surface2 px-2 py-2 text-left ${
                  isMetricActive('oi') ? 'text-green-700 dark:text-green-400' : ''
                }`}
              >
                OI
              </th>
              <th
                className={`sticky top-[29px] z-20 w-[94px] border-b border-r border-aoc-border bg-aoc-surface2 px-2 py-2 text-left ${
                  isMetricActive('chgOi') ? 'text-green-700 dark:text-green-400' : ''
                }`}
              >
                OI Chg
              </th>
              <th className="sticky top-[29px] z-20 w-[82px] border-b border-r border-aoc-border bg-aoc-surface2 px-2 py-2 text-left">
                IV / Δ
              </th>
              <th className="sticky top-[29px] z-20 w-[82px] border-b border-aoc-border bg-aoc-surface2 px-2 py-2 text-left">
                Rev LTP
              </th>
            </tr>
          </thead>

          <tbody>
            {dividerAfterIndex === -1 && visibleRows.length > 0 && renderSpotDividerRow()}

            {visibleRows.map((row, idx) => {
              const isSelected = selectedStrike === row.strike;
              const isResWeak = row.isHighestCallOI && summary.resistance.status !== 'Strong';
              const isSupWeak = row.isHighestPutOI && summary.support.status !== 'Strong';

              // Authentic AOC ITM warm-amber shading vs crisp surface for OTM
              const callBaseBg = row.callIsITM
                ? 'bg-[#fef3c7]/45 dark:bg-[#d9a64a]/[0.075]'
                : 'bg-aoc-surface';

              const putBaseBg = row.putIsITM
                ? 'bg-[#fef3c7]/45 dark:bg-[#d9a64a]/[0.075]'
                : 'bg-aoc-surface';

              const strikeCellBg = row.isATM
                ? 'bg-[#dfd2ba] dark:bg-[#3f3526]'
                : 'bg-[#efe8da] dark:bg-[#241f18]';

              const rowBorderBottom = 'border-b border-aoc-border/80';

              const callBarPct =
                barMetric === 'oi'
                  ? getBarWidthPct(row.call.oi, maxMetrics.maxOi)
                  : barMetric === 'vol'
                    ? getBarWidthPct(row.call.volume, maxMetrics.maxVol)
                    : getBarWidthPct(row.call.chgOi, maxMetrics.maxChgOi);

              const putBarPct =
                barMetric === 'oi'
                  ? getBarWidthPct(row.put.oi, maxMetrics.maxOi)
                  : barMetric === 'vol'
                    ? getBarWidthPct(row.put.volume, maxMetrics.maxVol)
                    : getBarWidthPct(row.put.chgOi, maxMetrics.maxChgOi);

              const callOiHeatClass = getHeatClass(row.call.oiHeat, 'call');
              const callChgHeatClass = getHeatClass(row.call.chgOiHeat, 'call');
              const callVolHeatClass = getHeatClass(row.call.volHeat, 'call');

              const putOiHeatClass = getHeatClass(row.put.oiHeat, 'put');
              const putChgHeatClass = getHeatClass(row.put.chgOiHeat, 'put');
              const putVolHeatClass = getHeatClass(row.put.volHeat, 'put');

              return (
                <Fragment key={row.strike}>
                  <tr
                    tabIndex={0}
                    onClick={() => onSelectStrike(row.strike)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectStrike(row.strike);
                      }
                    }}
                    aria-selected={isSelected}
                    className={`group cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-aoc-gold ${
                      isSelected ? 'ring-1 ring-inset ring-aoc-gold' : ''
                    }`}
                  >
                    {/* CALL: Rev LTP */}
                    <td
                      className={`font-num relative border-r border-aoc-border/60 px-2 py-1.5 text-right text-aoc-muted group-hover:bg-aoc-surface2/70 ${callBaseBg} ${rowBorderBottom}`}
                    >
                      {formatNumber(row.call.reversalPrice, 1)}
                    </td>

                    {/* CALL: IV / Delta */}
                    <td
                      className={`font-num relative border-r border-aoc-border/60 px-2 py-1.5 text-right leading-tight group-hover:bg-aoc-surface2/70 ${callBaseBg} ${rowBorderBottom}`}
                    >
                      <FlashOverlay dir={row.call.ivDir} seq={row.call.tickSeq} cellId="c-iv" />
                      <div className="relative z-10 text-aoc-text">{row.call.iv.toFixed(1)}%</div>
                      <div className="relative z-10 text-[9px] text-aoc-muted">
                        Δ {row.call.greeks.delta.toFixed(2)}
                      </div>
                    </td>

                    {/* CALL: OI Chg */}
                    <td
                      className={`font-num relative overflow-hidden border-r border-aoc-border/60 px-2 py-1.5 text-right leading-tight ${
                        callChgHeatClass || `${callBaseBg} group-hover:bg-aoc-surface2/70`
                      } ${rowBorderBottom} ${
                        row.call.chgOiHeat === 'highest'
                          ? 'font-bold'
                          : getChgOiTextColor(row.call.chgOi, row.call.chgOiHeat)
                      }`}
                    >
                      {isMetricActive('chgOi') && row.call.chgOiHeat === 'none' && callBarPct > 0 && (
                        <span
                          className="pointer-events-none absolute inset-y-0.5 right-0 rounded-l-sm bg-red-600/20 transition-all duration-300"
                          style={{ width: `${callBarPct}%` }}
                          aria-hidden="true"
                        />
                      )}
                      <FlashOverlay
                        dir={row.call.chgOiDir}
                        seq={row.call.tickSeq}
                        cellId="c-chg"
                        subtle={row.call.chgOiHeat === 'highest'}
                      />
                      <div className="relative z-10 font-semibold">
                        {row.call.chgOi > 0 ? '+' : ''}
                        {formatCompactOI(row.call.chgOi)}
                      </div>
                      {row.call.chgOiPctOfMax > 0 && (
                        <div
                          className={`relative z-10 text-[9px] ${
                            row.call.chgOiHeat === 'highest' ? 'text-white/85' : 'opacity-75'
                          }`}
                        >
                          {row.call.chgOiPctOfMax.toFixed(1)}%
                        </div>
                      )}
                    </td>

                    {/* CALL: OI */}
                    <td
                      className={`font-num relative overflow-hidden border-r border-aoc-border/60 px-2 py-1.5 text-right leading-tight ${
                        callOiHeatClass || `${callBaseBg} group-hover:bg-aoc-surface2/70`
                      } ${rowBorderBottom} ${
                        row.call.oiHeat === 'highest' ? 'font-bold' : 'font-semibold text-aoc-text'
                      }`}
                    >
                      {isMetricActive('oi') && row.call.oiHeat === 'none' && callBarPct > 0 && (
                        <span
                          className="pointer-events-none absolute inset-y-0.5 right-0 rounded-l-sm bg-red-600/20 transition-all duration-300"
                          style={{ width: `${callBarPct}%` }}
                          aria-hidden="true"
                        />
                      )}
                      <FlashOverlay
                        dir={row.call.oiDir}
                        seq={row.call.tickSeq}
                        cellId="c-oi"
                        subtle={row.call.oiHeat === 'highest'}
                      />
                      <div className="relative z-10">{formatCompactOI(row.call.oi)}</div>
                      {row.call.oiPctOfMax > 0 && (
                        <div
                          className={`relative z-10 text-[9px] ${
                            row.call.oiHeat === 'highest' ? 'text-white/85' : 'opacity-75'
                          }`}
                        >
                          {row.call.oiPctOfMax.toFixed(1)}%
                        </div>
                      )}
                    </td>

                    {/* CALL: Volume */}
                    <td
                      className={`font-num relative overflow-hidden border-r border-aoc-border/60 px-2 py-1.5 text-right leading-tight ${
                        callVolHeatClass || `${callBaseBg} group-hover:bg-aoc-surface2/70`
                      } ${rowBorderBottom} ${
                        row.call.volHeat === 'highest' ? 'font-bold' : 'text-aoc-text'
                      }`}
                    >
                      {isMetricActive('vol') && row.call.volHeat === 'none' && callBarPct > 0 && (
                        <span
                          className="pointer-events-none absolute inset-y-0.5 right-0 rounded-l-sm bg-red-600/20 transition-all duration-300"
                          style={{ width: `${callBarPct}%` }}
                          aria-hidden="true"
                        />
                      )}
                      <FlashOverlay
                        dir={row.call.volDir}
                        seq={row.call.tickSeq}
                        cellId="c-vol"
                        subtle={row.call.volHeat === 'highest'}
                      />
                      <div className="relative z-10 font-semibold">
                        {formatCompactOI(row.call.volume)}
                      </div>
                      {row.call.volPctOfMax > 0 && (
                        <div
                          className={`relative z-10 text-[9px] ${
                            row.call.volHeat === 'highest' ? 'text-white/85' : 'opacity-75'
                          }`}
                        >
                          {row.call.volPctOfMax.toFixed(1)}%
                        </div>
                      )}
                    </td>

                    {/* CALL: LTP / TV */}
                    <td
                      className={`font-num relative border-r border-aoc-border px-2 py-1.5 text-right leading-tight group-hover:bg-aoc-surface2/70 ${callBaseBg} ${rowBorderBottom}`}
                    >
                      <FlashOverlay dir={row.call.ltpDir} seq={row.call.tickSeq} cellId="c-ltp" />
                      <div className="relative z-10 font-bold text-aoc-text">
                        {formatNumber(row.call.ltp, 2)}
                      </div>
                      <div className="relative z-10 flex items-center justify-end gap-1 text-[9px]">
                        <span
                          className={
                            row.call.netChg >= 0
                              ? 'text-green-700 dark:text-green-400'
                              : 'text-red-700 dark:text-red-400'
                          }
                        >
                          {formatSigned(row.call.netChg, 1)}
                        </span>
                        <span className="text-aoc-muted">
                          TV {formatNumber(row.call.timeValue, 1)}
                        </span>
                      </div>
                    </td>

                    {/* CENTER: STRIKE + PCR + S/R Badges */}
                    <td
                      className={`font-num relative border-r border-aoc-border px-1.5 py-1.5 text-center group-hover:brightness-95 dark:group-hover:brightness-110 ${strikeCellBg} ${rowBorderBottom}`}
                    >
                      <div className="flex flex-col items-center justify-center gap-0.5 leading-none">
                        <span className="text-xs font-extrabold text-[#2b2214] dark:text-[#f5ead6]">
                          {formatNumber(row.strike, 0)}
                        </span>
                        <span className="text-[9px] font-semibold text-[#6e5f46] dark:text-[#c7b698]">
                          PCR {row.pcrOi.toFixed(2)}
                        </span>
                        {(row.isATM ||
                          row.isHighestCallOI ||
                          row.isSecondCallOI ||
                          row.isHighestPutOI ||
                          row.isSecondPutOI) && (
                          <div className="mt-0.5 flex flex-wrap items-center justify-center gap-0.5">
                            {row.isATM && (
                              <span className="rounded bg-aoc-gold px-1 py-0.5 text-[8px] font-extrabold uppercase tracking-wider text-stone-950">
                                ATM
                              </span>
                            )}
                            {row.isHighestCallOI && (
                              <span className="rounded bg-[#b91c1c] px-1 py-0.5 text-[8px] font-extrabold tracking-wide text-white dark:bg-[#dc2626]">
                                R1{isResWeak ? ` ${summary.resistance.status}` : ''}
                              </span>
                            )}
                            {row.isSecondCallOI && (
                              <span className="rounded bg-red-600/20 px-1 py-0.5 text-[8px] font-bold text-red-800 dark:text-red-300">
                                R2
                              </span>
                            )}
                            {row.isHighestPutOI && (
                              <span className="rounded bg-[#15803d] px-1 py-0.5 text-[8px] font-extrabold tracking-wide text-white dark:bg-[#16a34a]">
                                S1{isSupWeak ? ` ${summary.support.status}` : ''}
                              </span>
                            )}
                            {row.isSecondPutOI && (
                              <span className="rounded bg-green-600/20 px-1 py-0.5 text-[8px] font-bold text-green-800 dark:text-green-300">
                                S2
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* PUT: LTP / TV */}
                    <td
                      className={`font-num relative border-r border-aoc-border/60 px-2 py-1.5 text-left leading-tight group-hover:bg-aoc-surface2/70 ${putBaseBg} ${rowBorderBottom}`}
                    >
                      <FlashOverlay dir={row.put.ltpDir} seq={row.put.tickSeq} cellId="p-ltp" />
                      <div className="relative z-10 font-bold text-aoc-text">
                        {formatNumber(row.put.ltp, 2)}
                      </div>
                      <div className="relative z-10 flex items-center gap-1 text-[9px]">
                        <span className="text-aoc-muted">
                          TV {formatNumber(row.put.timeValue, 1)}
                        </span>
                        <span
                          className={
                            row.put.netChg >= 0
                              ? 'text-green-700 dark:text-green-400'
                              : 'text-red-700 dark:text-red-400'
                          }
                        >
                          {formatSigned(row.put.netChg, 1)}
                        </span>
                      </div>
                    </td>

                    {/* PUT: Volume */}
                    <td
                      className={`font-num relative overflow-hidden border-r border-aoc-border/60 px-2 py-1.5 text-left leading-tight ${
                        putVolHeatClass || `${putBaseBg} group-hover:bg-aoc-surface2/70`
                      } ${rowBorderBottom} ${
                        row.put.volHeat === 'highest' ? 'font-bold' : 'text-aoc-text'
                      }`}
                    >
                      {isMetricActive('vol') && row.put.volHeat === 'none' && putBarPct > 0 && (
                        <span
                          className="pointer-events-none absolute inset-y-0.5 left-0 rounded-r-sm bg-green-600/20 transition-all duration-300"
                          style={{ width: `${putBarPct}%` }}
                          aria-hidden="true"
                        />
                      )}
                      <FlashOverlay
                        dir={row.put.volDir}
                        seq={row.put.tickSeq}
                        cellId="p-vol"
                        subtle={row.put.volHeat === 'highest'}
                      />
                      <div className="relative z-10 font-semibold">
                        {formatCompactOI(row.put.volume)}
                      </div>
                      {row.put.volPctOfMax > 0 && (
                        <div
                          className={`relative z-10 text-[9px] ${
                            row.put.volHeat === 'highest' ? 'text-white/85' : 'opacity-75'
                          }`}
                        >
                          {row.put.volPctOfMax.toFixed(1)}%
                        </div>
                      )}
                    </td>

                    {/* PUT: OI */}
                    <td
                      className={`font-num relative overflow-hidden border-r border-aoc-border/60 px-2 py-1.5 text-left leading-tight ${
                        putOiHeatClass || `${putBaseBg} group-hover:bg-aoc-surface2/70`
                      } ${rowBorderBottom} ${
                        row.put.oiHeat === 'highest' ? 'font-bold' : 'font-semibold text-aoc-text'
                      }`}
                    >
                      {isMetricActive('oi') && row.put.oiHeat === 'none' && putBarPct > 0 && (
                        <span
                          className="pointer-events-none absolute inset-y-0.5 left-0 rounded-r-sm bg-green-600/20 transition-all duration-300"
                          style={{ width: `${putBarPct}%` }}
                          aria-hidden="true"
                        />
                      )}
                      <FlashOverlay
                        dir={row.put.oiDir}
                        seq={row.put.tickSeq}
                        cellId="p-oi"
                        subtle={row.put.oiHeat === 'highest'}
                      />
                      <div className="relative z-10">{formatCompactOI(row.put.oi)}</div>
                      {row.put.oiPctOfMax > 0 && (
                        <div
                          className={`relative z-10 text-[9px] ${
                            row.put.oiHeat === 'highest' ? 'text-white/85' : 'opacity-75'
                          }`}
                        >
                          {row.put.oiPctOfMax.toFixed(1)}%
                        </div>
                      )}
                    </td>

                    {/* PUT: OI Chg */}
                    <td
                      className={`font-num relative overflow-hidden border-r border-aoc-border/60 px-2 py-1.5 text-left leading-tight ${
                        putChgHeatClass || `${putBaseBg} group-hover:bg-aoc-surface2/70`
                      } ${rowBorderBottom} ${
                        row.put.chgOiHeat === 'highest'
                          ? 'font-bold'
                          : getChgOiTextColor(row.put.chgOi, row.put.chgOiHeat)
                      }`}
                    >
                      {isMetricActive('chgOi') && row.put.chgOiHeat === 'none' && putBarPct > 0 && (
                        <span
                          className="pointer-events-none absolute inset-y-0.5 left-0 rounded-r-sm bg-green-600/20 transition-all duration-300"
                          style={{ width: `${putBarPct}%` }}
                          aria-hidden="true"
                        />
                      )}
                      <FlashOverlay
                        dir={row.put.chgOiDir}
                        seq={row.put.tickSeq}
                        cellId="p-chg"
                        subtle={row.put.chgOiHeat === 'highest'}
                      />
                      <div className="relative z-10 font-semibold">
                        {row.put.chgOi > 0 ? '+' : ''}
                        {formatCompactOI(row.put.chgOi)}
                      </div>
                      {row.put.chgOiPctOfMax > 0 && (
                        <div
                          className={`relative z-10 text-[9px] ${
                            row.put.chgOiHeat === 'highest' ? 'text-white/85' : 'opacity-75'
                          }`}
                        >
                          {row.put.chgOiPctOfMax.toFixed(1)}%
                        </div>
                      )}
                    </td>

                    {/* PUT: IV / Delta */}
                    <td
                      className={`font-num relative border-r border-aoc-border/60 px-2 py-1.5 text-left leading-tight group-hover:bg-aoc-surface2/70 ${putBaseBg} ${rowBorderBottom}`}
                    >
                      <FlashOverlay dir={row.put.ivDir} seq={row.put.tickSeq} cellId="p-iv" />
                      <div className="relative z-10 text-aoc-text">{row.put.iv.toFixed(1)}%</div>
                      <div className="relative z-10 text-[9px] text-aoc-muted">
                        Δ {row.put.greeks.delta.toFixed(2)}
                      </div>
                    </td>

                    {/* PUT: Rev LTP */}
                    <td
                      className={`font-num relative px-2 py-1.5 text-left text-aoc-muted group-hover:bg-aoc-surface2/70 ${putBaseBg} ${rowBorderBottom}`}
                    >
                      {formatNumber(row.put.reversalPrice, 1)}
                    </td>
                  </tr>

                  {idx === dividerAfterIndex && renderSpotDividerRow()}
                </Fragment>
              );
            })}
          </tbody>

          {/* Sticky Totals Footer */}
          <tfoot>
            <tr className="font-num text-[11px] font-bold">
              <td
                colSpan={2}
                className="sticky bottom-0 z-10 border-r border-t border-aoc-border bg-aoc-surface2 px-2 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-aoc-muted"
              >
                Totals
              </td>
              <td
                className={`sticky bottom-0 z-10 border-r border-t border-aoc-border bg-aoc-surface2 px-2 py-2 text-right ${
                  totals.callChgOi >= 0
                    ? 'text-green-700 dark:text-green-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {totals.callChgOi > 0 ? '+' : ''}
                {formatCompactOI(totals.callChgOi)}
              </td>
              <td className="sticky bottom-0 z-10 border-r border-t border-aoc-border bg-aoc-surface2 px-2 py-2 text-right text-red-700 dark:text-red-400">
                {formatCompactOI(totals.callOi)}
              </td>
              <td className="sticky bottom-0 z-10 border-r border-t border-aoc-border bg-aoc-surface2 px-2 py-2 text-right text-aoc-text">
                {formatCompactOI(totals.callVol)}
              </td>
              <td className="sticky bottom-0 z-10 border-r border-t border-aoc-border bg-aoc-surface2 px-2 py-2 text-right text-[10px] font-medium text-aoc-muted">
                Click row
              </td>

              <td className="sticky bottom-0 z-10 border-r border-t border-aoc-border bg-[#e8dfd0] px-2 py-2 text-center text-[10px] font-extrabold text-[#3a2f1d] dark:bg-[#2c251b] dark:text-[#e6d5b8]">
                PCR {summary.pcrOi.toFixed(2)}
              </td>

              <td className="sticky bottom-0 z-10 border-r border-t border-aoc-border bg-aoc-surface2 px-2 py-2 text-left text-[10px] font-medium text-aoc-muted">
                {visibleRows.length}/{rows.length} rows
              </td>
              <td className="sticky bottom-0 z-10 border-r border-t border-aoc-border bg-aoc-surface2 px-2 py-2 text-left text-aoc-text">
                {formatCompactOI(totals.putVol)}
              </td>
              <td className="sticky bottom-0 z-10 border-r border-t border-aoc-border bg-aoc-surface2 px-2 py-2 text-left text-green-700 dark:text-green-400">
                {formatCompactOI(totals.putOi)}
              </td>
              <td
                className={`sticky bottom-0 z-10 border-r border-t border-aoc-border bg-aoc-surface2 px-2 py-2 text-left ${
                  totals.putChgOi >= 0
                    ? 'text-green-700 dark:text-green-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {totals.putChgOi > 0 ? '+' : ''}
                {formatCompactOI(totals.putChgOi)}
              </td>
              <td
                colSpan={2}
                className="sticky bottom-0 z-10 border-t border-aoc-border bg-aoc-surface2 px-2 py-2 text-left text-[10px] font-semibold uppercase tracking-wide text-aoc-muted"
              >
                Totals
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
