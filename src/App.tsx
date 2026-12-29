import { useCallback, useEffect, useState } from 'react';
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
import { useOptionChain } from './hooks/useOptionChain';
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
  const [calcSeed, setCalcSeed] = useState<CalcSeed | null>(null);

  const {
    symbol,
    expiry,
    snapshot,
    paused,
    setSymbol,
    setExpiry,
    togglePause,
    stepTick,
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

  // Global Escape-key handler (close modal first, then drawer)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isCalcOpen) {
        setIsCalcOpen(false);
      } else if (selectedStrike !== null) {
        setSelectedStrike(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCalcOpen, selectedStrike]);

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

  return (
    <div className="flex min-h-screen flex-col bg-aoc-bg text-aoc-text transition-colors">
      <HeaderBar
        symbol={symbol}
        expiry={expiry}
        snapshot={snapshot}
        paused={paused}
        theme={theme}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onSymbolChange={handleSymbolChange}
        onExpiryChange={handleExpiryChange}
        onTogglePause={togglePause}
        onStepTick={stepTick}
        onOpenCalculator={handleOpenCalcFromHeader}
        onToggleTheme={handleToggleTheme}
      />

      <main className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-3 px-3 py-3 sm:px-4">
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
      </main>

      <Footer />

      <StrikeDrawer
        snapshot={snapshot}
        selectedStrike={selectedStrike}
        theme={theme}
        onClose={() => setSelectedStrike(null)}
        onOpenCalculator={handleOpenCalcFromDrawer}
      />

      <ReversalCalculatorModal
        isOpen={isCalcOpen}
        snapshot={snapshot}
        selectedStrike={selectedStrike}
        seed={calcSeed}
        onClose={() => setIsCalcOpen(false)}
      />
    </div>
  );
}
