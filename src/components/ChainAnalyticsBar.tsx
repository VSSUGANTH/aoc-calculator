import { ArrowRightLeft, Gauge, Layers } from 'lucide-react';
import type { OptionChainSnapshot } from '../types/market';
import {
  formatCompactOI,
  formatGex,
  formatNumber,
  formatSigned,
} from '../utils/aocMath';

interface ChainAnalyticsBarProps {
  snapshot: OptionChainSnapshot;
}

export function ChainAnalyticsBar({ snapshot }: ChainAnalyticsBarProps) {
  const { summary } = snapshot;

  return (
    <section aria-label="Option Chain Analytics Summary" className="space-y-2.5">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* 1. PCR, CPR & GEX Summary */}
        <div className="rounded-xl border border-aoc-border bg-aoc-surface p-3.5 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-aoc-text">
              <Gauge className="h-3.5 w-3.5 text-aoc-gold" />
              PCR, CPR &amp; GEX Summary
            </h3>
            <span className="font-num rounded border border-aoc-gold/30 bg-aoc-gold/10 px-1.5 py-0.5 text-[10px] font-bold text-aoc-gold">
              {summary.pcrBias}
            </span>
          </div>

          <div className="font-num grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border border-aoc-border bg-aoc-surface2/70 px-2.5 py-1.5">
              <div className="font-sans text-[9px] font-semibold uppercase text-aoc-muted">
                PCR OI
              </div>
              <div className="text-sm font-bold text-aoc-text">{summary.pcrOi.toFixed(2)}</div>
            </div>
            <div className="rounded-lg border border-aoc-border bg-aoc-surface2/70 px-2.5 py-1.5">
              <div className="font-sans text-[9px] font-semibold uppercase text-aoc-muted">
                PCR Chg OI
              </div>
              <div
                className={`text-sm font-bold ${
                  summary.pcrChgOi >= 1
                    ? 'text-green-700 dark:text-green-400'
                    : summary.pcrChgOi < 0
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-aoc-text'
                }`}
              >
                {summary.pcrChgOi.toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg border border-aoc-border bg-aoc-surface2/70 px-2.5 py-1.5">
              <div className="font-sans text-[9px] font-semibold uppercase text-aoc-muted">
                CPR Vol
              </div>
              <div className="text-sm font-bold text-aoc-text">{summary.cprVol.toFixed(2)}</div>
            </div>
            <div className="rounded-lg border border-aoc-border bg-aoc-surface2/70 px-2.5 py-1.5">
              <div className="font-sans text-[9px] font-semibold uppercase text-aoc-muted">
                GEX
              </div>
              <div
                className={`truncate text-xs font-bold leading-5 ${
                  summary.gex >= 0
                    ? 'text-green-700 dark:text-green-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {formatGex(summary.gex)}
              </div>
            </div>
          </div>

          <div className="font-num mt-2.5 overflow-hidden rounded-lg border border-aoc-border text-[11px]">
            <table className="w-full">
              <thead>
                <tr className="border-b border-aoc-border bg-aoc-surface2 text-[9px] font-bold uppercase tracking-wider text-aoc-muted">
                  <th className="px-2.5 py-1 text-left font-sans">Totals</th>
                  <th className="px-2.5 py-1 text-right text-red-700 dark:text-red-400">CE</th>
                  <th className="px-2.5 py-1 text-right text-green-700 dark:text-green-400">PE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-aoc-border/60">
                <tr>
                  <td className="px-2.5 py-1 font-sans text-aoc-muted">Open Interest</td>
                  <td className="px-2.5 py-1 text-right font-semibold text-aoc-text">
                    {formatCompactOI(summary.totalCallOi)}
                  </td>
                  <td className="px-2.5 py-1 text-right font-semibold text-aoc-text">
                    {formatCompactOI(summary.totalPutOi)}
                  </td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1 font-sans text-aoc-muted">OI Change</td>
                  <td
                    className={`px-2.5 py-1 text-right font-semibold ${
                      summary.totalCallChgOi >= 0
                        ? 'text-green-700 dark:text-green-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {summary.totalCallChgOi > 0 ? '+' : ''}
                    {formatCompactOI(summary.totalCallChgOi)}
                  </td>
                  <td
                    className={`px-2.5 py-1 text-right font-semibold ${
                      summary.totalPutChgOi >= 0
                        ? 'text-green-700 dark:text-green-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {summary.totalPutChgOi > 0 ? '+' : ''}
                    {formatCompactOI(summary.totalPutChgOi)}
                  </td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1 font-sans text-aoc-muted">Volume</td>
                  <td className="px-2.5 py-1 text-right font-semibold text-aoc-text">
                    {formatCompactOI(summary.totalCallVol)}
                  </td>
                  <td className="px-2.5 py-1 text-right font-semibold text-aoc-text">
                    {formatCompactOI(summary.totalPutVol)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* 2. Time Value Near Spot & Split Bar */}
        <div className="flex flex-col justify-between rounded-xl border border-aoc-border bg-aoc-surface p-3.5 shadow-sm">
          <div>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-aoc-text">
                <Layers className="h-3.5 w-3.5 text-aoc-gold" />
                Time Value Near Spot
              </h3>
              <span className="font-num text-[10px] font-medium text-aoc-muted">
                ATM {formatNumber(summary.atmStrike, 0)}
              </span>
            </div>

            {/* Stacked Visual Split Bar */}
            <div className="mt-3 flex h-7 w-full overflow-hidden rounded-lg border border-aoc-border">
              <div
                className="flex items-center justify-center bg-[#991b1b] text-[10px] font-bold text-white transition-all duration-300"
                style={{ width: `${summary.tvCallPct}%` }}
                title={`TV CE: ${summary.tvCallPct.toFixed(1)}%`}
              >
                {summary.tvCallPct >= 14 ? `${summary.tvCallPct.toFixed(0)}%` : ''}
              </div>
              <div
                className="flex items-center justify-center bg-[#dc2626] text-[10px] font-bold text-white transition-all duration-300"
                style={{ width: `${summary.ltpCallPct}%` }}
                title={`LTP CE: ${summary.ltpCallPct.toFixed(1)}%`}
              >
                {summary.ltpCallPct >= 14 ? `${summary.ltpCallPct.toFixed(0)}%` : ''}
              </div>
              <div
                className="flex items-center justify-center bg-[#16a34a] text-[10px] font-bold text-white transition-all duration-300"
                style={{ width: `${summary.ltpPutPct}%` }}
                title={`LTP PE: ${summary.ltpPutPct.toFixed(1)}%`}
              >
                {summary.ltpPutPct >= 14 ? `${summary.ltpPutPct.toFixed(0)}%` : ''}
              </div>
              <div
                className="flex items-center justify-center bg-[#166534] text-[10px] font-bold text-white transition-all duration-300"
                style={{ width: `${summary.tvPutPct}%` }}
                title={`TV PE: ${summary.tvPutPct.toFixed(1)}%`}
              >
                {summary.tvPutPct >= 14 ? `${summary.tvPutPct.toFixed(0)}%` : ''}
              </div>
            </div>

            {/* 4-segment breakdown labels */}
            <div className="font-num mt-2.5 grid grid-cols-4 gap-1.5 text-center text-[10px]">
              <div className="rounded-md border border-aoc-border bg-aoc-surface2/70 py-1.5">
                <div className="flex items-center justify-center gap-1 font-sans text-[9px] text-aoc-muted">
                  <span className="h-2 w-2 rounded-sm bg-[#991b1b]" />
                  TV CE
                </div>
                <div className="font-bold text-aoc-text">{summary.tvCallPct.toFixed(1)}%</div>
              </div>
              <div className="rounded-md border border-aoc-border bg-aoc-surface2/70 py-1.5">
                <div className="flex items-center justify-center gap-1 font-sans text-[9px] text-aoc-muted">
                  <span className="h-2 w-2 rounded-sm bg-[#dc2626]" />
                  LTP CE
                </div>
                <div className="font-bold text-aoc-text">{summary.ltpCallPct.toFixed(1)}%</div>
              </div>
              <div className="rounded-md border border-aoc-border bg-aoc-surface2/70 py-1.5">
                <div className="flex items-center justify-center gap-1 font-sans text-[9px] text-aoc-muted">
                  <span className="h-2 w-2 rounded-sm bg-[#16a34a]" />
                  LTP PE
                </div>
                <div className="font-bold text-aoc-text">{summary.ltpPutPct.toFixed(1)}%</div>
              </div>
              <div className="rounded-md border border-aoc-border bg-aoc-surface2/70 py-1.5">
                <div className="flex items-center justify-center gap-1 font-sans text-[9px] text-aoc-muted">
                  <span className="h-2 w-2 rounded-sm bg-[#166534]" />
                  TV PE
                </div>
                <div className="font-bold text-aoc-text">{summary.tvPutPct.toFixed(1)}%</div>
              </div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-red-600/25 bg-red-600/[0.06] px-2.5 py-2">
              <div className="text-[9px] font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
                Near-Spot CE TV
              </div>
              <div className="font-num mt-0.5 text-sm font-bold text-aoc-text">
                ₹{formatNumber(summary.nearSpotCallTv, 2)}
              </div>
            </div>
            <div className="rounded-lg border border-green-600/25 bg-green-600/[0.06] px-2.5 py-2">
              <div className="text-[9px] font-bold uppercase tracking-wider text-green-700 dark:text-green-400">
                Near-Spot PE TV
              </div>
              <div className="font-num mt-0.5 text-sm font-bold text-aoc-text">
                ₹{formatNumber(summary.nearSpotPutTv, 2)}
              </div>
            </div>
          </div>
        </div>

        {/* 3. Greeks Summary Table */}
        <div className="rounded-xl border border-aoc-border bg-aoc-surface p-3.5 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-aoc-text">
              Greeks Summary (ATM)
            </h3>
            <span className="font-num text-[10px] font-medium text-aoc-gold">
              Strike {formatNumber(summary.atmStrike, 0)}
            </span>
          </div>

          <div className="overflow-hidden rounded-lg border border-aoc-border">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-aoc-border bg-aoc-surface2 text-[10px] font-bold uppercase tracking-wider text-aoc-muted">
                  <th className="px-2.5 py-1.5 text-left">Greek</th>
                  <th className="px-2.5 py-1.5 text-right text-red-700 dark:text-red-400">
                    Call
                  </th>
                  <th className="px-2.5 py-1.5 text-right text-green-700 dark:text-green-400">
                    Put
                  </th>
                  <th className="px-2.5 py-1.5 text-right text-aoc-gold">Diff</th>
                </tr>
              </thead>
              <tbody className="font-num divide-y divide-aoc-border/60 text-[11px]">
                {summary.greeksSummary.map((row) => {
                  const sfx = row.suffix ?? '';
                  return (
                    <tr key={row.label} className="hover:bg-aoc-surface2/50">
                      <td className="px-2.5 py-1.5 font-sans font-semibold text-aoc-text">
                        {row.label}
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-aoc-text">
                        {row.call.toFixed(row.decimals)}
                        {sfx}
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-aoc-text">
                        {row.put.toFixed(row.decimals)}
                        {sfx}
                      </td>
                      <td
                        className={`px-2.5 py-1.5 text-right font-semibold ${
                          row.diff > 0
                            ? 'text-green-700 dark:text-green-400'
                            : row.diff < 0
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-aoc-muted'
                        }`}
                      >
                        {formatSigned(row.diff, row.decimals, sfx)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent S/R Shifts (SFB / SFT) Strip */}
      {summary.shiftEvents.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-aoc-border bg-aoc-surface px-3.5 py-2 shadow-sm">
          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-aoc-gold">
            <ArrowRightLeft className="h-3.5 w-3.5" />
            Recent S/R Shifts
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {summary.shiftEvents.slice(-6).map((ev, i) => (
              <span
                key={`${ev.side}-${ev.tag}-${ev.time}-${i}`}
                className={`font-num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                  ev.side === 'S'
                    ? 'border-green-600/35 bg-green-600/15 text-green-800 dark:text-green-300'
                    : 'border-red-600/35 bg-red-600/15 text-red-800 dark:text-red-300'
                }`}
              >
                <span>{ev.tag}</span>
                <span>
                  {formatNumber(ev.fromStrike, 0)} → {formatNumber(ev.toStrike, 0)}
                </span>
                <span className="opacity-70">@{ev.time}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
