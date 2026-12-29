import {
  Calculator,
  ChevronDown,
  Columns2,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Sun,
  Table2,
} from 'lucide-react';
import { SYMBOL_LIST, SYMBOLS } from '../services/marketFeed';
import type { Exchange, OptionChainSnapshot, SymbolId } from '../types/market';
import { formatINR, formatSigned } from '../utils/aocMath';

export type ViewMode = 'chain' | 'split';

interface HeaderBarProps {
  symbol: SymbolId;
  expiry: string;
  snapshot: OptionChainSnapshot;
  paused: boolean;
  theme: 'dark' | 'light';
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  onSymbolChange: (symbol: SymbolId) => void;
  onExpiryChange: (expiry: string) => void;
  onTogglePause: () => void;
  onStepTick: () => void;
  onOpenCalculator: () => void;
  onToggleTheme: () => void;
}

function exchangeBadgeClass(exchange: Exchange): string {
  switch (exchange) {
    case 'NSE':
      return 'border-aoc-gold/35 bg-aoc-gold/10 text-aoc-gold';
    case 'BSE':
      return 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300';
    case 'MCX':
      return 'border-orange-500/35 bg-orange-500/10 text-orange-700 dark:text-orange-300';
  }
}

export function HeaderBar({
  symbol,
  expiry,
  snapshot,
  paused,
  theme,
  viewMode,
  onViewModeChange,
  onSymbolChange,
  onExpiryChange,
  onTogglePause,
  onStepTick,
  onOpenCalculator,
  onToggleTheme,
}: HeaderBarProps) {
  const { config, summary } = snapshot;
  const isPositive = summary.spotChange >= 0;
  const spotFlashClass =
    summary.spotDir === 'up'
      ? 'flash-up'
      : summary.spotDir === 'down'
        ? 'flash-down'
        : '';

  const updatedTime = new Date(summary.updatedAt).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  return (
    <header className="sticky top-0 z-30 border-b border-aoc-border bg-aoc-surface/90 backdrop-blur-md transition-colors">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2.5 px-3 py-2 sm:px-4">
        {/* Left: AOC Brand + Selectors + Live Spot/Basis */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Brand Emblem */}
          <div className="flex items-center gap-2 pr-1">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-aoc-gold/45 bg-aoc-gold/15 shadow-sm">
              <span className="font-num text-[11px] font-extrabold tracking-tight text-aoc-gold">
                AOC
              </span>
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight text-aoc-text">
                  AOC
                </span>
                <span className="hidden rounded border border-aoc-gold/30 bg-aoc-gold/10 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider text-aoc-gold sm:inline-block">
                  v27.2
                </span>
              </div>
              <p className="hidden text-[10px] font-medium text-aoc-muted sm:block">
                Advance Option Chain
              </p>
            </div>
          </div>

          <div className="hidden h-6 w-px bg-aoc-border sm:block" />

          {/* Symbol Selector */}
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <select
                aria-label="Select trading symbol"
                value={symbol}
                onChange={(e) => onSymbolChange(e.target.value as SymbolId)}
                className="appearance-none rounded-lg border border-aoc-border bg-aoc-surface2 py-1.5 pl-2.5 pr-7 text-xs font-semibold text-aoc-text outline-none transition hover:border-aoc-gold/50 focus:border-aoc-gold focus:ring-1 focus:ring-aoc-gold/30"
              >
                {SYMBOL_LIST.map((cfg) => (
                  <option key={cfg.id} value={cfg.id}>
                    {cfg.id} · {cfg.exchange} · Lot {cfg.lotSize}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-aoc-muted" />
            </div>
            <span
              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${exchangeBadgeClass(config.exchange)}`}
            >
              {config.exchange}
            </span>
            <span className="font-num hidden rounded border border-aoc-border bg-aoc-surface2 px-1.5 py-0.5 text-[10px] font-medium text-aoc-muted lg:inline-block">
              Lot {config.lotSize}
            </span>
          </div>

          {/* Expiry Selector */}
          <div className="relative">
            <select
              aria-label="Select expiry date"
              value={expiry}
              onChange={(e) => onExpiryChange(e.target.value)}
              className="font-num appearance-none rounded-lg border border-aoc-border bg-aoc-surface2 py-1.5 pl-2.5 pr-7 text-xs font-medium text-aoc-text outline-none transition hover:border-aoc-gold/50 focus:border-aoc-gold focus:ring-1 focus:ring-aoc-gold/30"
            >
              {SYMBOLS[symbol].expiries.map((exp) => (
                <option key={exp} value={exp}>
                  {exp}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-aoc-muted" />
          </div>

          {/* Live Spot + F-S Basis Ticker */}
          <div
            className="relative flex items-center gap-2 overflow-hidden rounded-lg border border-aoc-border bg-aoc-surface2 px-2.5 py-1"
            title={`Prev Close: ${formatINR(summary.prevClose)} · Future: ${formatINR(summary.futurePrice)} · Updated ${updatedTime}`}
          >
            {spotFlashClass && (
              <span
                key={`spot-${summary.tickCount}`}
                className={`pointer-events-none absolute inset-0 ${spotFlashClass}`}
                aria-hidden="true"
              />
            )}
            <span className="relative text-[10px] font-semibold uppercase tracking-wider text-aoc-gold">
              Spot
            </span>
            <span className="font-num relative text-xs font-bold text-aoc-text sm:text-sm">
              {formatINR(summary.spot)}
            </span>
            <span
              className={`font-num relative text-[11px] font-semibold ${
                isPositive
                  ? 'text-green-700 dark:text-green-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {formatSigned(summary.spotChange)} ({formatSigned(summary.spotChangePct, 2, '%')})
            </span>
            <span className="hidden h-3.5 w-px bg-aoc-border md:block" />
            <span className="font-num relative hidden text-[10px] font-medium text-aoc-muted md:inline">
              F-S{' '}
              <span
                className={
                  summary.futureBasis >= 0
                    ? 'font-semibold text-green-700 dark:text-green-400'
                    : 'font-semibold text-red-700 dark:text-red-400'
                }
              >
                {formatSigned(summary.futureBasis, 1)}
              </span>
            </span>
          </div>
        </div>

        {/* Right: View Mode + Feed Status + Actions */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Chain | Split View Toggle */}
          <div
            role="group"
            aria-label="Workspace view mode"
            className="flex items-center rounded-lg border border-aoc-border bg-aoc-surface2 p-0.5"
          >
            <button
              type="button"
              onClick={() => onViewModeChange('chain')}
              aria-pressed={viewMode === 'chain'}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                viewMode === 'chain'
                  ? 'bg-aoc-surface text-aoc-gold shadow-sm ring-1 ring-aoc-border'
                  : 'text-aoc-muted hover:text-aoc-text'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>Chain</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('split')}
              aria-pressed={viewMode === 'split'}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                viewMode === 'split'
                  ? 'bg-aoc-surface text-aoc-gold shadow-sm ring-1 ring-aoc-border'
                  : 'text-aoc-muted hover:text-aoc-text'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span>Split</span>
            </button>
          </div>

          {/* Live / Paused Status Pill */}
          <div
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              paused
                ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-green-600/35 bg-green-600/10 text-green-700 dark:text-green-400'
            }`}
            title={`Last tick: ${updatedTime} (Tick #${summary.tickCount})`}
          >
            <span className="relative flex h-2 w-2">
              {!paused && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  paused ? 'bg-amber-500' : 'bg-green-600 dark:bg-green-500'
                }`}
              />
            </span>
            <span>{paused ? 'Paused' : 'Live'}</span>
            <span className="font-num hidden text-[10px] opacity-75 xl:inline">{updatedTime}</span>
          </div>

          {/* Play / Pause Toggle */}
          <button
            type="button"
            onClick={onTogglePause}
            aria-label={paused ? 'Resume live feed' : 'Pause live feed'}
            title={paused ? 'Resume live updates' : 'Pause live updates'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-aoc-border bg-aoc-surface2 text-aoc-text transition hover:border-aoc-gold/50 hover:text-aoc-gold focus:outline-none focus:ring-2 focus:ring-aoc-gold/40"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>

          {/* Manual Step Tick */}
          <button
            type="button"
            onClick={onStepTick}
            aria-label="Trigger next market tick"
            title="Step next tick manually"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-aoc-border bg-aoc-surface2 text-aoc-text transition hover:border-aoc-gold/50 hover:text-aoc-gold focus:outline-none focus:ring-2 focus:ring-aoc-gold/40"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          {/* Reversal Calculator Button */}
          <button
            type="button"
            onClick={onOpenCalculator}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-aoc-gold/50 bg-aoc-gold/15 px-2.5 text-xs font-semibold text-aoc-gold shadow-sm transition hover:bg-aoc-gold/25 focus:outline-none focus:ring-2 focus:ring-aoc-gold/40"
          >
            <Calculator className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reversal Calc</span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-aoc-border bg-aoc-surface2 text-aoc-gold transition hover:border-aoc-gold/50 hover:bg-aoc-gold/10 focus:outline-none focus:ring-2 focus:ring-aoc-gold/40"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
