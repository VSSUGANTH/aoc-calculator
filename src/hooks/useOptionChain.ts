import { useCallback, useEffect, useState } from 'react';
import { clearUpstoxToken, upstoxFeed } from '../services/upstoxFeed';
import type {
  FeedState,
  MarketFeedProvider,
  OptionChainSnapshot,
  SymbolId,
  UpstoxConfig,
} from '../types/market';

export interface UseOptionChainResult {
  symbol: SymbolId;
  expiry: string;
  customKey: string;
  snapshot: OptionChainSnapshot | null;
  feedState: FeedState;
  config: UpstoxConfig;
  paused: boolean;
  setSymbol: (nextSymbol: SymbolId) => void;
  setExpiry: (nextExpiry: string) => void;
  setCustomKey: (instrumentKey: string | null, label?: string) => void;
  togglePause: () => void;
  refreshNow: () => Promise<void>;
  applyConfig: (next: Partial<UpstoxConfig>) => void;
  disconnect: () => void;
}

export function useOptionChain(feed: MarketFeedProvider = upstoxFeed): UseOptionChainResult {
  const [snapshot, setSnapshot] = useState<OptionChainSnapshot | null>(() => feed.getSnapshot());
  const [feedState, setFeedState] = useState<FeedState>(() => feed.getState());
  const [config, setConfig] = useState<UpstoxConfig>(() => feed.getConfig());
  const [symbol, setSymbolState] = useState<SymbolId>(() => snapshot?.symbol ?? 'NIFTY');
  const [expiry, setExpiryState] = useState<string>(() => snapshot?.expiry ?? '');
  const [customKey, setCustomKeyState] = useState<string>('');
  const [paused, setPaused] = useState<boolean>(() => feed.isPaused());

  useEffect(() => {
    setSnapshot(feed.getSnapshot());
    setFeedState(feed.getState());
    setConfig(feed.getConfig());
    setPaused(feed.isPaused());

    const unsubscribeSnapshot = feed.subscribe((nextSnap) => {
      setSnapshot(nextSnap);
      if (nextSnap) {
        setSymbolState(nextSnap.symbol);
        setExpiryState(nextSnap.expiry);
      }
    });

    const unsubscribeState = feed.subscribeState((nextState) => {
      setFeedState(nextState);
      setExpiryState((prev) => {
        if (nextState.expiries.length === 0) return '';
        if (prev && nextState.expiries.includes(prev)) return prev;
        return nextState.expiries[0];
      });
    });

    return () => {
      unsubscribeSnapshot();
      unsubscribeState();
    };
  }, [feed]);

  const setSymbol = useCallback(
    (nextSymbol: SymbolId) => {
      setCustomKeyState('');
      setSymbolState(nextSymbol);
      setExpiryState('');
      feed.selectSymbol(nextSymbol);
    },
    [feed],
  );

  const setExpiry = useCallback(
    (nextExpiry: string) => {
      const trimmed = nextExpiry.trim();
      setExpiryState(trimmed);
      feed.selectExpiry(trimmed);
    },
    [feed],
  );

  const setCustomKey = useCallback(
    (instrumentKey: string | null, label?: string) => {
      const trimmed = instrumentKey?.trim() || '';
      setCustomKeyState(trimmed);
      setExpiryState('');
      feed.setCustomInstrumentKey(trimmed || null, label);
    },
    [feed],
  );

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      feed.setPaused(next);
      return next;
    });
  }, [feed]);

  const refreshNow = useCallback(async () => {
    await feed.refreshNow();
  }, [feed]);

  const applyConfig = useCallback(
    (next: Partial<UpstoxConfig>) => {
      feed.configure(next);
      setConfig(feed.getConfig());
      setPaused(feed.isPaused());
    },
    [feed],
  );

  const disconnect = useCallback(() => {
    clearUpstoxToken();
    feed.configure({ accessToken: '', rememberToken: false });
    feed.disconnect();
    setConfig(feed.getConfig());
    setPaused(feed.isPaused());
    setExpiryState('');
  }, [feed]);

  return {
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
  };
}
