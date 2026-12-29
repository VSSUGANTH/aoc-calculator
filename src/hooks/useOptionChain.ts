import { useCallback, useEffect, useState } from 'react';
import { SYMBOLS, marketFeed } from '../services/marketFeed';
import type { MarketFeedProvider, OptionChainSnapshot, SymbolId } from '../types/market';

export interface UseOptionChainResult {
  symbol: SymbolId;
  expiry: string;
  snapshot: OptionChainSnapshot;
  paused: boolean;
  setSymbol: (nextSymbol: SymbolId) => void;
  setExpiry: (nextExpiry: string) => void;
  togglePause: () => void;
  stepTick: () => void;
}

export function useOptionChain(feed: MarketFeedProvider = marketFeed): UseOptionChainResult {
  const [snapshot, setSnapshot] = useState<OptionChainSnapshot>(() => feed.getSnapshot());
  const [symbol, setSymbolState] = useState<SymbolId>(() => snapshot.symbol);
  const [expiry, setExpiryState] = useState<string>(() => snapshot.expiry);
  const [paused, setPaused] = useState<boolean>(() => feed.isPaused());

  useEffect(() => {
    const initial = feed.getSnapshot(symbol, expiry);
    setSnapshot(initial);
    const unsubscribe = feed.subscribe((next) => {
      setSnapshot(next);
    });
    return () => {
      unsubscribe();
    };
    // Re-subscribe only if the feed provider instance changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed]);

  const setSymbol = useCallback(
    (nextSymbol: SymbolId) => {
      const nextExpiry = SYMBOLS[nextSymbol].expiries[0];
      const nextSnap = feed.getSnapshot(nextSymbol, nextExpiry);
      setSymbolState(nextSymbol);
      setExpiryState(nextSnap.expiry);
      setSnapshot(nextSnap);
    },
    [feed],
  );

  const setExpiry = useCallback(
    (nextExpiry: string) => {
      const nextSnap = feed.getSnapshot(symbol, nextExpiry);
      setExpiryState(nextSnap.expiry);
      setSnapshot(nextSnap);
    },
    [feed, symbol],
  );

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      feed.setPaused(next);
      return next;
    });
  }, [feed]);

  const stepTick = useCallback(() => {
    feed.triggerTick();
  }, [feed]);

  return {
    symbol,
    expiry,
    snapshot,
    paused,
    setSymbol,
    setExpiry,
    togglePause,
    stepTick,
  };
}
