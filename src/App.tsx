import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Calculator,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { ChainAnalyticsBar } from './components/ChainAnalyticsBar';
import { Footer } from './components/Footer';
import { HeaderBar, type ViewMode } from './components/HeaderBar';
import { KpiStrip } from './components/KpiStrip';
import {
  OptionChainTable,
  type BarMetric,
  type StrikeRange,
} from './components/OptionChainTable';
import {
  ReversalCalculatorModal,
  type CalcSeed,
} from './components/ReversalCalculatorModal';
import { SplitPriceChart } from './components/SplitPriceChart';
import { StrikeDrawer } from './components/StrikeDrawer';
import { UpstoxConfigModal } from './components/UpstoxConfigModal';
import { useOptionChain } from './hooks/useOptionChain';
import { SYMBOL_LIST } from './services/upstoxFeed';
import type { SymbolId } from './types/market';

type Theme = 'dark' | 'light';

const THEME_STORAGE_KEY = 'aoc-theme';

function readInitialTheme(): Theme {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(readInitialTheme);
  const [viewMode, setViewMode] = useState<ViewMode>('chain');
  const [strikeRange, setStrikeRange] = useState<StrikeRange>(10);
  const [barMetric, setBarMetric] = useState<BarMetric>('oi');
  const [selectedStrike, setSelectedStrike] = useState<number | null>(null);
  const [isCalcOpen, setIsCalcOpen] = useState<boolean>(false);
  const [isUpstoxOpen, setIsUpstoxOpen] = useState<boolean>(false);
  const [calcSeed, setCalcSeed] = useState<CalcSeed | null>(null);

  const {
    symbol,
    expiry,
    customKey,
    snapshot,
    feedState,
    config,
    paused,
    setSymbol,
    setExpiry,
    setCustomKey,
    togglePause,
    refreshNow,
    applyConfig,
    disconnect,
  } = useOptionChain();

  // Sync Tailwind dark class and persist preference
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write failures (private browsing / restricted storage)
    }
  }, [theme]);

  // Global Escape-key handler (close topmost overlay first)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isUpstoxOpen) {
        setIsUpstoxOpen(false);
      } else if (isCalcOpen) {
        setIsCalcOpen(false);
      } else if (selectedStrike !== null) {
        setSelectedStrike(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isUpstoxOpen, isCalcOpen, selectedStrike]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const handleSymbolChange = useCallback(
    (nextSymbol: SymbolId) => {
      setSelectedStrike(null);
      setSymbol(nextSymbol);
    },
    [setSymbol],
  );

  const handleExpiryChange = useCallback(
    (nextExpiry: string) => {
      setSelectedStrike(null);
      setExpiry(nextExpiry);
    },
    [setExpiry],
  );

  const handleOpenCalcFromHeader = useCallback(() => {
    setCalcSeed(null);
    setIsCalcOpen(true);
  }, []);

  const handleOpenCalcFromDrawer = useCallback((seed: CalcSeed) => {
    setCalcSeed(seed);
    setIsCalcOpen(true);
  }, []);

  const handleRefresh = useCallback(() => {
    void refreshNow();
  }, [refreshNow]);

  const isConnecting = feedState.status === 'connecting' || (feedState.isFetching && !snapshot);

  return (
    <div className="flex min-h-screen flex-col bg-aoc-bg text-aoc-text transition-colors">
      <HeaderBar
        symbol={symbol}
        expiry={expiry}
        customKey={customKey}
        snapshot={snapshot}
        feedState={feedState}
        paused={paused}
        theme={theme}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onSymbolChange={handleSymbolChange}
        onExpiryChange={handleExpiryChange}
        onTogglePause={togglePause}
        onRefresh={handleRefresh}
        onOpenCalculator={handleOpenCalcFromHeader}
        onOpenUpstoxConfig={() => setIsUpstoxOpen(true)}
        onToggleTheme={handleToggleTheme}
      />

      <main className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-3 px-3 py-3 sm:px-4">
        {/* Non-destructive error banner when stale snapshot is still on screen */}
        {feedState.status === 'error' && snapshot !== null && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-600/40 bg-red-600/10 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300"
          >
            <div className="flex min-w-0 items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0">
                <span className="font-bold">Upstox refresh failed</span>
                <span className="mx-1.5 opacity-60">·</span>
                <span className="break-words">
                  {feedState.error || 'Showing the last received snapshot.'}
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={feedState.isFetching}
                className="flex items-center gap-1 rounded-lg border border-red-600/40 bg-aoc-surface px-2.5 py-1 text-[11px] font-semibold text-red-800 transition hover:bg-red-600/15 disabled:opacity-50 dark:text-red-200"
              >
                <RefreshCw className={`h-3 w-3 ${feedState.isFetching ? 'animate-spin' : ''}`} />
                Retry
              </button>
              <button
                type="button"
                onClick={() => setIsUpstoxOpen(true)}
                className="flex items-center gap-1 rounded-lg bg-aoc-gold px-2.5 py-1 text-[11px] font-bold text-stone-950 transition hover:brightness-110"
              >
                <KeyRound className="h-3 w-3" />
                Update Token
              </button>
            </div>
          </div>
        )}

        {snapshot === null ? (
          <section
            aria-label="Connect Upstox API"
            className="mx-auto my-4 flex w-full max-w-3xl flex-1 flex-col justify-center"
          >
            <div className="overflow-hidden rounded-2xl border border-aoc-border bg-aoc-surface shadow-lg">
              <div className="border-b border-aoc-border bg-aoc-surface2/80 px-6 py-5 sm:px-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-aoc-gold/45 bg-aoc-gold/15 text-aoc-gold">
                      {isConnecting ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <KeyRound className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <h1 className="text-lg font-bold tracking-tight text-aoc-text sm:text-xl">
                        {isConnecting
                          ? 'Connecting to Upstox API v2…'
                          : 'Connect Upstox API'}
                      </h1>
                      <p className="text-xs text-aoc-muted">
                        Real-time NSE &amp; BSE option chains, broker Greeks, and intraday candles
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-aoc-gold/35 bg-aoc-gold/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-aoc-gold">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Zero Simulated Data
                  </span>
                </div>
              </div>

              <div className="space-y-5 px-6 py-5 sm:px-8 sm:py-6">
                {feedState.error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-red-600/40 bg-red-600/10 px-4 py-3 text-xs text-red-800 dark:text-red-300"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="min-w-0 leading-relaxed">
                      <div className="font-bold">
                        Upstox API Error
                        {feedState.lastErrorCode !== null ? ` (${feedState.lastErrorCode})` : ''}
                      </div>
                      <div className="mt-0.5 break-words">{feedState.error}</div>
                    </div>
                  </div>
                )}

                <p className="text-xs leading-relaxed text-aoc-muted sm:text-sm">
                  {isConnecting
                    ? `Fetching live option contracts, chain rows, spot quote, and 1-minute candles for ${feedState.sourceLabel}…`
                    : 'This workspace renders strictly live market data from your Upstox API v2 account. No placeholder prices, fake OI, or simulated candles are shown.'}
                </p>

                {/* Action CTAs */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsUpstoxOpen(true)}
                    className="flex items-center gap-2 rounded-lg bg-aoc-gold px-4 py-2.5 text-xs font-bold text-stone-950 shadow-sm transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-aoc-gold/50"
                  >
                    <KeyRound className="h-4 w-4" />
                    {config.accessToken ? 'Update Upstox API Settings' : 'Connect Upstox API'}
                  </button>

                  {config.accessToken && !isConnecting && (
                    <button
                      type="button"
                      onClick={handleRefresh}
                      className="flex items-center gap-1.5 rounded-lg border border-aoc-border bg-aoc-surface2 px-3.5 py-2.5 text-xs font-semibold text-aoc-text transition hover:border-aoc-gold/50 hover:text-aoc-gold"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry Fetch
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleOpenCalcFromHeader}
                    className="flex items-center gap-2 rounded-lg border border-aoc-border bg-aoc-surface2 px-4 py-2.5 text-xs font-semibold text-aoc-text transition hover:border-aoc-gold/50 hover:text-aoc-gold focus:outline-none focus:ring-2 focus:ring-aoc-gold/40"
                  >
                    <Calculator className="h-4 w-4 text-aoc-gold" />
                    Open Manual Reversal Calculator
                  </button>
                </div>

                {/* Supported NSE & BSE Keys */}
                <div>
                  <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-aoc-muted">
                    Supported NSE &amp; BSE Index Keys
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {SYMBOL_LIST.map((item) => {
                      const isActive = !customKey && symbol === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSymbolChange(item.id)}
                          className={`rounded-xl border px-3 py-2 text-left transition ${
                            isActive
                              ? 'border-aoc-gold/60 bg-aoc-gold/10'
                              : 'border-aoc-border bg-aoc-surface2/60 hover:border-aoc-gold/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-aoc-text">{item.label}</span>
                            <span
                              className={`rounded border px-1 py-0.5 text-[9px] font-bold ${
                                item.exchange === 'NSE'
                                  ? 'border-aoc-gold/35 bg-aoc-gold/10 text-aoc-gold'
                                  : 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                              }`}
                            >
                              {item.exchange}
                            </span>
                          </div>
                          <div className="font-num mt-1 truncate text-[10px] text-aoc-muted">
                            {item.instrumentKey}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Helpful notes */}
                <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-aoc-border bg-aoc-bg/60 p-3.5 text-[11px] leading-relaxed text-aoc-muted sm:grid-cols-2">
                  <div>
                    <span className="font-semibold text-aoc-text">Custom F&amp;O Stocks:</span>{' '}
                    Inside the Upstox API modal, enter any Upstox underlying key such as{' '}
                    <code className="font-num rounded border border-aoc-border bg-aoc-surface2 px-1 py-0.5 text-[10px] text-aoc-gold">
                      NSE_EQ|INE002A01018
                    </code>{' '}
                    (RELIANCE). Note: MCX option chains are not supported by Upstox{' '}
                    <code className="font-num text-[10px]">/v2/option/chain</code>.
                  </div>
                  <div>
                    <span className="font-semibold text-aoc-text">Daily Token Expiry:</span>{' '}
                    Upstox access tokens expire daily at{' '}
                    <span className="font-semibold text-aoc-text">3:30 AM IST</span>. By default,
                    tokens stay in <code className="font-num text-[10px]">sessionStorage</code>{' '}
                    and proxy cleanly via <code className="font-num text-[10px]">/api/upstox</code>.
                  </div>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <>
            <KpiStrip snapshot={snapshot} onSelectStrike={setSelectedStrike} />

            {viewMode === 'split' ? (
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1fr_420px]">
                <OptionChainTable
                  snapshot={snapshot}
                  strikeRange={strikeRange}
                  barMetric={barMetric}
                  selectedStrike={selectedStrike}
                  onStrikeRangeChange={setStrikeRange}
                  onBarMetricChange={setBarMetric}
                  onSelectStrike={setSelectedStrike}
                />
                <SplitPriceChart snapshot={snapshot} theme={theme} />
              </div>
            ) : (
              <OptionChainTable
                snapshot={snapshot}
                strikeRange={strikeRange}
                barMetric={barMetric}
                selectedStrike={selectedStrike}
                onStrikeRangeChange={setStrikeRange}
                onBarMetricChange={setBarMetric}
                onSelectStrike={setSelectedStrike}
              />
            )}

            <ChainAnalyticsBar snapshot={snapshot} />
          </>
        )}
      </main>

      <Footer />

      {snapshot !== null && (
        <StrikeDrawer
          snapshot={snapshot}
          selectedStrike={selectedStrike}
          theme={theme}
          onClose={() => setSelectedStrike(null)}
          onOpenCalculator={handleOpenCalcFromDrawer}
        />
      )}

      <ReversalCalculatorModal
        isOpen={isCalcOpen}
        snapshot={snapshot}
        selectedStrike={selectedStrike}
        seed={calcSeed}
        onClose={() => setIsCalcOpen(false)}
      />

      <UpstoxConfigModal
        isOpen={isUpstoxOpen}
        config={config}
        symbol={symbol}
        customKey={customKey}
        onClose={() => setIsUpstoxOpen(false)}
        onApplyConfig={applyConfig}
        onSetCustomKey={setCustomKey}
        onDisconnect={disconnect}
      />
    </div>
  );
}
