import { useMemo, useState } from 'react';
import {
  BarChart3,
  Calculator,
  Shield,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { OptionChainSnapshot } from '../types/market';
import {
  computeDteFromExpiry,
  formatCompactOI,
  formatExpiryDisplay,
  formatINR,
  formatNumber,
  formatSigned,
} from '../utils/aocMath';
import type { CalcSeed } from './ReversalCalculatorModal';

interface StrikeDrawerProps {
  snapshot: OptionChainSnapshot;
  selectedStrike: number | null;
  theme: 'dark' | 'light';
  onClose: () => void;
  onOpenCalculator: (seed: CalcSeed) => void;
}

type ChartMetric = 'oi' | 'chgOi';

export function StrikeDrawer({
  snapshot,
  selectedStrike,
  theme,
  onClose,
  onOpenCalculator,
}: StrikeDrawerProps) {
  const [chartMetric, setChartMetric] = useState<ChartMetric>('oi');

  const row = useMemo(
    () =>
      selectedStrike !== null
        ? snapshot.rows.find((r) => r.strike === selectedStrike) ?? null
        : null,
    [snapshot.rows, selectedStrike],
  );

  const surroundingData = useMemo(() => {
    if (!row) return [];
    const idx = snapshot.rows.findIndex((r) => r.strike === row.strike);
    const start = Math.max(0, idx - 5);
    const end = Math.min(snapshot.rows.length, idx + 6);
    return snapshot.rows.slice(start, end).map((r) => ({
      strike: r.strike,
      label: formatNumber(r.strike, 0),
      callVal: chartMetric === 'oi' ? r.call.oi : r.call.chgOi,
      putVal: chartMetric === 'oi' ? r.put.oi : r.put.chgOi,
    }));
  }, [snapshot.rows, row, chartMetric]);

  if (!row) return null;

  const { summary, config } = snapshot;
  const isDark = theme === 'dark';

  const eos = row.put.reversalPrice;
  const eor = row.call.reversalPrice;
  const putBe = row.put.breakEven;
  const callBe = row.call.breakEven;
  const totalStrikeOi = Math.max(row.call.oi + row.put.oi, 1);
  const strikePcr = row.call.oi > 0 ? row.put.oi / row.call.oi : row.put.oi > 0 ? 9.99 : 1;
  const callShare = (row.call.oi / totalStrikeOi) * 100;
  const putShare = (row.put.oi / totalStrikeOi) * 100;

  // Position markers along the horizontal reversal bar
  const zoneMin = Math.min(putBe, eos, row.strike, summary.spot);
  const zoneMax = Math.max(callBe, eor, row.strike, summary.spot);
  const zoneSpan = Math.max(zoneMax - zoneMin, 1);
  const padMin = zoneMin - zoneSpan * 0.08;
  const padMax = zoneMax + zoneSpan * 0.08;
  const padSpan = Math.max(padMax - padMin, 1);
  const posPctNum = (val: number) => Math.max(2, Math.min(98, ((val - padMin) / padSpan) * 100));
  const posPct = (val: number) => `${posPctNum(val)}%`;

  const moneynessLabel = row.isATM
    ? 'ATM Strike'
    : row.callIsITM
      ? 'Call ITM · Put OTM'
      : 'Put ITM · Call OTM';

  const hasBidAsk =
    row.call.bidPrice !== undefined ||
    row.call.askPrice !== undefined ||
    row.put.bidPrice !== undefined ||
    row.put.askPrice !== undefined;

  const hasPop = row.call.pop !== undefined || row.put.pop !== undefined;

  const formatBidAsk = (bid?: number, bidQty?: number, ask?: number, askQty?: number) => {
    const bidStr =
      bid !== undefined ? `${formatNumber(bid, 2)}${bidQty !== undefined ? ` (${formatCompactOI(bidQty)})` : ''}` : '—';
    const askStr =
      ask !== undefined ? `${formatNumber(ask, 2)}${askQty !== undefined ? ` (${formatCompactOI(askQty)})` : ''}` : '—';
    return `${bidStr} / ${askStr}`;
  };

  const handleOpenCalc = () => {
    const defaultDte = computeDteFromExpiry(snapshot.expiry);
    onOpenCalculator({
      spot: summary.spot,
      strike: row.strike,
      step: config.step,
      callLtp: row.call.ltp,
      putLtp: row.put.ltp,
      callOi: row.call.oi,
      putOi: row.put.oi,
      callChgOi: row.call.chgOi,
      putChgOi: row.put.chgOi,
      callVolume: row.call.volume,
      putVolume: row.put.volume,
      iv: Math.round(((row.call.iv + row.put.iv) / 2) * 100) / 100,
      dte: defaultDte,
    });
  };

  const gridStroke = isDark ? 'rgba(217, 166, 74, 0.14)' : '#E2DDD2';
  const axisTickFill = isDark ? '#A8A298' : '#78716C';
  const goldStroke = isDark ? '#D9A64A' : '#B47814';

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Strike ${row.strike} detailed analytics`}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-aoc-border bg-aoc-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-aoc-border bg-aoc-surface2/70 px-4 py-3">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="font-num text-xl font-bold text-aoc-text">
                {formatNumber(row.strike, 0)}
              </h2>
              <span className="rounded border border-aoc-border bg-aoc-bg px-1.5 py-0.5 text-[10px] font-semibold text-aoc-muted">
                {config.label} · {formatExpiryDisplay(snapshot.expiry)}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  row.isATM
                    ? 'bg-aoc-gold text-stone-950'
                    : 'bg-aoc-bg text-aoc-muted ring-1 ring-aoc-border'
                }`}
              >
                {moneynessLabel}
              </span>
              {row.isHighestCallOI && (
                <span className="flex items-center gap-0.5 rounded bg-[#b91c1c] px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-[#dc2626]">
                  <Shield className="h-2.5 w-2.5" /> R1 Resistance ({summary.resistance.status})
                </span>
              )}
              {row.isSecondCallOI && (
                <span className="rounded bg-red-600/20 px-1.5 py-0.5 text-[10px] font-bold text-red-800 dark:text-red-300">
                  R2 Secondary Resistance
                </span>
              )}
              {row.isHighestPutOI && (
                <span className="flex items-center gap-0.5 rounded bg-[#15803d] px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-[#16a34a]">
                  <Shield className="h-2.5 w-2.5" /> S1 Support ({summary.support.status})
                </span>
              )}
              {row.isSecondPutOI && (
                <span className="rounded bg-green-600/20 px-1.5 py-0.5 text-[10px] font-bold text-green-800 dark:text-green-300">
                  S2 Secondary Support
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close strike drawer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-aoc-border bg-aoc-bg text-aoc-muted transition hover:border-aoc-gold/50 hover:text-aoc-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {/* Side-by-side Call vs Put Breakdown (including TV, Intrinsic & Black-Scholes Greeks) */}
          <div className="overflow-hidden rounded-xl border border-aoc-border">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-aoc-border bg-aoc-surface2 text-[10px] font-bold uppercase tracking-wider">
                  <th className="px-3 py-2 text-left text-red-700 dark:text-red-400">
                    Call (CE)
                  </th>
                  <th className="px-3 py-2 text-center text-aoc-muted">Metric</th>
                  <th className="px-3 py-2 text-right text-green-700 dark:text-green-400">
                    Put (PE)
                  </th>
                </tr>
              </thead>
              <tbody className="font-num divide-y divide-aoc-border/60 bg-aoc-bg/40">
                <tr>
                  <td className="px-3 py-1.5 font-semibold text-aoc-text">
                    {formatINR(row.call.ltp)}
                  </td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    LTP
                  </td>
                  <td className="px-3 py-1.5 text-right font-semibold text-aoc-text">
                    {formatINR(row.put.ltp)}
                  </td>
                </tr>
                <tr>
                  <td
                    className={`px-3 py-1.5 font-medium ${
                      row.call.netChg >= 0
                        ? 'text-green-700 dark:text-green-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {formatSigned(row.call.netChg, 2)}
                  </td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    Net Chg
                  </td>
                  <td
                    className={`px-3 py-1.5 text-right font-medium ${
                      row.put.netChg >= 0
                        ? 'text-green-700 dark:text-green-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {formatSigned(row.put.netChg, 2)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-1.5 text-aoc-text">
                    {formatINR(row.call.timeValue)}
                  </td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    Time Value
                  </td>
                  <td className="px-3 py-1.5 text-right text-aoc-text">
                    {formatINR(row.put.timeValue)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-1.5 text-aoc-muted">
                    {formatINR(row.call.intrinsicValue)}
                  </td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    Intrinsic Value
                  </td>
                  <td className="px-3 py-1.5 text-right text-aoc-muted">
                    {formatINR(row.put.intrinsicValue)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-1.5 font-medium text-aoc-text">
                    {formatCompactOI(row.call.oi)}
                  </td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    Open Interest
                  </td>
                  <td className="px-3 py-1.5 text-right font-medium text-aoc-text">
                    {formatCompactOI(row.put.oi)}
                  </td>
                </tr>
                <tr>
                  <td
                    className={`px-3 py-1.5 font-medium ${
                      row.call.chgOi >= 0
                        ? 'text-green-700 dark:text-green-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {row.call.chgOi > 0 ? '+' : ''}
                    {formatCompactOI(row.call.chgOi)}
                  </td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    Chg in OI
                  </td>
                  <td
                    className={`px-3 py-1.5 text-right font-medium ${
                      row.put.chgOi >= 0
                        ? 'text-green-700 dark:text-green-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {row.put.chgOi > 0 ? '+' : ''}
                    {formatCompactOI(row.put.chgOi)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-1.5 text-aoc-text">
                    {formatCompactOI(row.call.volume)}
                  </td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    Volume
                  </td>
                  <td className="px-3 py-1.5 text-right text-aoc-text">
                    {formatCompactOI(row.put.volume)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-1.5 text-aoc-text">{row.call.iv.toFixed(2)}%</td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    IV %
                  </td>
                  <td className="px-3 py-1.5 text-right text-aoc-text">
                    {row.put.iv.toFixed(2)}%
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-1.5 text-aoc-gold">{row.call.greeks.delta.toFixed(4)}</td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    Delta (Δ)
                  </td>
                  <td className="px-3 py-1.5 text-right text-aoc-gold">
                    {row.put.greeks.delta.toFixed(4)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-1.5 text-aoc-text">{row.call.greeks.gamma.toFixed(6)}</td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    Gamma (Γ)
                  </td>
                  <td className="px-3 py-1.5 text-right text-aoc-text">
                    {row.put.greeks.gamma.toFixed(6)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-1.5 text-red-700 dark:text-red-400">
                    {row.call.greeks.theta.toFixed(2)}
                  </td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    Theta (Θ / day)
                  </td>
                  <td className="px-3 py-1.5 text-right text-red-700 dark:text-red-400">
                    {row.put.greeks.theta.toFixed(2)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-1.5 text-aoc-text">{row.call.greeks.vega.toFixed(2)}</td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    Vega (V / 1% IV)
                  </td>
                  <td className="px-3 py-1.5 text-right text-aoc-text">
                    {row.put.greeks.vega.toFixed(2)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-1.5 font-semibold text-red-700 dark:text-red-400">
                    {formatINR(eor)}
                  </td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    Reversal (EOR / EOS)
                  </td>
                  <td className="px-3 py-1.5 text-right font-semibold text-green-700 dark:text-green-400">
                    {formatINR(eos)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-1.5 text-aoc-muted">{formatINR(callBe)}</td>
                  <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                    Break-even
                  </td>
                  <td className="px-3 py-1.5 text-right text-aoc-muted">{formatINR(putBe)}</td>
                </tr>
                {hasBidAsk && (
                  <tr>
                    <td className="px-3 py-1.5 text-[10px] text-aoc-text">
                      {formatBidAsk(
                        row.call.bidPrice,
                        row.call.bidQty,
                        row.call.askPrice,
                        row.call.askQty,
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                      Bid / Ask (Qty)
                    </td>
                    <td className="px-3 py-1.5 text-right text-[10px] text-aoc-text">
                      {formatBidAsk(
                        row.put.bidPrice,
                        row.put.bidQty,
                        row.put.askPrice,
                        row.put.askQty,
                      )}
                    </td>
                  </tr>
                )}
                {hasPop && (
                  <tr>
                    <td className="px-3 py-1.5 font-medium text-aoc-gold">
                      {row.call.pop !== undefined ? `${row.call.pop.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-3 py-1.5 text-center font-sans text-[11px] text-aoc-muted">
                      POP %
                    </td>
                    <td className="px-3 py-1.5 text-right font-medium text-aoc-gold">
                      {row.put.pop !== undefined ? `${row.put.pop.toFixed(1)}%` : '—'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Reversal Points & Visual Zone */}
          <div className="rounded-xl border border-aoc-border bg-aoc-surface2/60 p-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-aoc-text">
                Reversal Points &amp; Zone
              </h3>
              <span className="font-num text-[10px] text-aoc-muted">
                Spot {formatINR(summary.spot)}
              </span>
            </div>

            <div className="relative mt-4 h-4 rounded-full bg-aoc-border">
              {/* Highlighted EOS -> EOR reversal corridor */}
              <div
                className="absolute inset-y-0 rounded-full bg-gradient-to-r from-[#16a34a]/50 via-aoc-gold/45 to-[#dc2626]/50"
                style={{
                  left: posPct(Math.min(eos, eor)),
                  right: `${100 - posPctNum(Math.max(eos, eor))}%`,
                }}
              />
              {/* Put BE marker */}
              <span
                className="absolute top-1/2 h-3.5 w-1 -translate-x-1/2 -translate-y-1/2 rounded bg-green-800 dark:bg-green-300"
                style={{ left: posPct(putBe) }}
                title={`Put Break-even: ${formatINR(putBe)}`}
              />
              {/* EOS marker */}
              <span
                className="absolute top-1/2 h-5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded bg-[#16a34a] ring-2 ring-aoc-surface"
                style={{ left: posPct(eos) }}
                title={`EOS: ${formatINR(eos)}`}
              />
              {/* Strike marker */}
              <span
                className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded bg-aoc-text/70"
                style={{ left: posPct(row.strike) }}
                title={`Strike: ${formatNumber(row.strike, 0)}`}
              />
              {/* Spot marker */}
              <span
                className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-aoc-gold ring-2 ring-aoc-bg"
                style={{ left: posPct(summary.spot) }}
                title={`Spot: ${formatINR(summary.spot)}`}
              />
              {/* EOR marker */}
              <span
                className="absolute top-1/2 h-5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded bg-[#dc2626] ring-2 ring-aoc-surface"
                style={{ left: posPct(eor) }}
                title={`EOR: ${formatINR(eor)}`}
              />
              {/* Call BE marker */}
              <span
                className="absolute top-1/2 h-3.5 w-1 -translate-x-1/2 -translate-y-1/2 rounded bg-red-800 dark:bg-red-300"
                style={{ left: posPct(callBe) }}
                title={`Call Break-even: ${formatINR(callBe)}`}
              />
            </div>

            <div className="font-num mt-3 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
              <div className="rounded-lg border border-aoc-border bg-aoc-bg px-2 py-1.5">
                <div className="font-sans text-[9px] font-semibold uppercase text-green-700 dark:text-green-400">
                  Put BE
                </div>
                <div className="font-semibold text-aoc-text">{formatNumber(putBe, 1)}</div>
              </div>
              <div className="rounded-lg border border-green-600/40 bg-aoc-bg px-2 py-1.5">
                <div className="font-sans text-[9px] font-semibold uppercase text-green-700 dark:text-green-400">
                  EOS
                </div>
                <div className="font-bold text-green-700 dark:text-green-300">
                  {formatNumber(eos, 1)}
                </div>
              </div>
              <div className="rounded-lg border border-red-600/40 bg-aoc-bg px-2 py-1.5">
                <div className="font-sans text-[9px] font-semibold uppercase text-red-700 dark:text-red-400">
                  EOR
                </div>
                <div className="font-bold text-red-700 dark:text-red-300">
                  {formatNumber(eor, 1)}
                </div>
              </div>
              <div className="rounded-lg border border-aoc-border bg-aoc-bg px-2 py-1.5">
                <div className="font-sans text-[9px] font-semibold uppercase text-red-700 dark:text-red-400">
                  Call BE
                </div>
                <div className="font-semibold text-aoc-text">{formatNumber(callBe, 1)}</div>
              </div>
            </div>
          </div>

          {/* Strike S/R Strength & PCR Meter */}
          <div className="rounded-xl border border-aoc-border bg-aoc-surface2/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-aoc-text">
                Strike OI Dominance &amp; PCR
              </h3>
              <span className="font-num flex items-center gap-1 rounded border border-aoc-border bg-aoc-bg px-2 py-0.5 text-[11px] font-bold text-aoc-text">
                {strikePcr >= 1.1 ? (
                  <TrendingUp className="h-3 w-3 text-green-600 dark:text-green-400" />
                ) : strikePcr <= 0.9 ? (
                  <TrendingDown className="h-3 w-3 text-red-600 dark:text-red-400" />
                ) : null}
                PCR {strikePcr.toFixed(2)}
              </span>
            </div>

            <div className="mt-2.5 flex h-3 w-full overflow-hidden rounded-full bg-aoc-border">
              <div
                className="h-full bg-[#dc2626] transition-all duration-300"
                style={{ width: `${callShare}%` }}
              />
              <div
                className="h-full bg-[#16a34a] transition-all duration-300"
                style={{ width: `${putShare}%` }}
              />
            </div>

            <div className="font-num mt-1.5 flex items-center justify-between text-[11px]">
              <span className="text-red-700 dark:text-red-400">
                Call {callShare.toFixed(1)}% · Str {row.call.oiStrengthPct.toFixed(0)}%
              </span>
              <span className="text-green-700 dark:text-green-400">
                Str {row.put.oiStrengthPct.toFixed(0)}% · Put {putShare.toFixed(1)}%
              </span>
            </div>
          </div>

          {/* Surrounding ±5 Strikes Chart */}
          <div className="rounded-xl border border-aoc-border bg-aoc-surface2/60 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-aoc-text">
                <BarChart3 className="h-3.5 w-3.5 text-aoc-gold" />
                ±5 Strike Comparison
              </h3>
              <div className="flex items-center rounded-md border border-aoc-border bg-aoc-bg p-0.5">
                <button
                  type="button"
                  onClick={() => setChartMetric('oi')}
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                    chartMetric === 'oi'
                      ? 'bg-aoc-gold text-stone-950'
                      : 'text-aoc-muted hover:text-aoc-text'
                  }`}
                >
                  OI
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('chgOi')}
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                    chartMetric === 'chgOi'
                      ? 'bg-aoc-gold text-stone-950'
                      : 'text-aoc-muted hover:text-aoc-text'
                  }`}
                >
                  Chg OI
                </button>
              </div>
            </div>

            <div className="h-[210px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={surroundingData}
                  margin={{ top: 8, right: 6, left: -10, bottom: 2 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisTickFill, fontSize: 10 }}
                    axisLine={{ stroke: gridStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) => formatCompactOI(v)}
                    tick={{ fill: axisTickFill, fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: isDark ? 'rgba(217,166,74,0.08)' : 'rgba(120,113,108,0.08)' }}
                    contentStyle={{
                      backgroundColor: isDark ? '#1C1A17' : '#FFFFFF',
                      borderColor: isDark ? '#3A352D' : '#E2DDD2',
                      borderRadius: '8px',
                      fontSize: '11px',
                      color: isDark ? '#F5F2EB' : '#1C1917',
                    }}
                    formatter={(value, name) => [
                      typeof value === 'number' ? formatCompactOI(value) : String(value ?? ''),
                      name === 'callVal'
                        ? chartMetric === 'oi'
                          ? 'Call OI'
                          : 'Call Chg OI'
                        : chartMetric === 'oi'
                          ? 'Put OI'
                          : 'Put Chg OI',
                    ]}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '10px' }}
                    formatter={(value: string) =>
                      value === 'callVal' ? 'Calls (CE)' : 'Puts (PE)'
                    }
                  />
                  {chartMetric === 'chgOi' && (
                    <ReferenceLine y={0} stroke={isDark ? '#57534E' : '#A8A29E'} />
                  )}
                  <ReferenceLine
                    x={formatNumber(row.strike, 0)}
                    stroke={goldStroke}
                    strokeDasharray="3 3"
                    strokeWidth={1.5}
                  />
                  <Bar
                    dataKey="callVal"
                    fill="#dc2626"
                    radius={chartMetric === 'oi' ? [3, 3, 0, 0] : [2, 2, 2, 2]}
                    maxBarSize={18}
                  />
                  <Bar
                    dataKey="putVal"
                    fill="#16a34a"
                    radius={chartMetric === 'oi' ? [3, 3, 0, 0] : [2, 2, 2, 2]}
                    maxBarSize={18}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Footer Action */}
        <div className="border-t border-aoc-border bg-aoc-surface2/70 px-4 py-3">
          <button
            type="button"
            onClick={handleOpenCalc}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-aoc-gold px-4 py-2 text-xs font-bold text-stone-950 shadow-sm transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-aoc-gold/50"
          >
            <Calculator className="h-4 w-4" />
            Open in Reversal Calculator
          </button>
        </div>
      </aside>
    </div>
  );
}
