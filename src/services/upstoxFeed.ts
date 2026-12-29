import type {
  Exchange,
  FeedState,
  FeedStateListener,
  MarketFeedProvider,
  OptionChainSnapshot,
  PriceBar,
  RawOptionRow,
  RawSideData,
  ShiftEvent,
  SnapshotListener,
  SymbolConfig,
  SymbolId,
  UpstoxConfig,
} from '../types/market';
import { computeSummaryAndFlags } from '../utils/aocMath';

const STORAGE_SETTINGS_KEY = 'aoc_upstox_settings_v1';
const STORAGE_LOCAL_TOKEN_KEY = 'aoc_upstox_token_v1';
const STORAGE_SESSION_TOKEN_KEY = 'aoc_upstox_session_token_v1';
const CANDLE_REFRESH_INTERVAL_MS = 30_000;
const CONTRACT_CACHE_TTL_MS = 5 * 60_000;
const MIN_POLL_INTERVAL_MS = 1_000;

export const SYMBOLS: Record<SymbolId, SymbolConfig> = {
  NIFTY: {
    id: 'NIFTY',
    label: 'NIFTY 50',
    exchange: 'NSE',
    instrumentKey: 'NSE_INDEX|Nifty 50',
    step: 50,
    lotSize: 75,
    expiries: [],
  },
  BANKNIFTY: {
    id: 'BANKNIFTY',
    label: 'BANK NIFTY',
    exchange: 'NSE',
    instrumentKey: 'NSE_INDEX|Nifty Bank',
    step: 100,
    lotSize: 30,
    expiries: [],
  },
  FINNIFTY: {
    id: 'FINNIFTY',
    label: 'FIN NIFTY',
    exchange: 'NSE',
    instrumentKey: 'NSE_INDEX|Nifty Fin Service',
    step: 50,
    lotSize: 65,
    expiries: [],
  },
  MIDCPNIFTY: {
    id: 'MIDCPNIFTY',
    label: 'MIDCP NIFTY',
    exchange: 'NSE',
    instrumentKey: 'NSE_INDEX|NIFTY MID SELECT',
    step: 25,
    lotSize: 120,
    expiries: [],
  },
  SENSEX: {
    id: 'SENSEX',
    label: 'SENSEX',
    exchange: 'BSE',
    instrumentKey: 'BSE_INDEX|SENSEX',
    step: 100,
    lotSize: 20,
    expiries: [],
  },
  BANKEX: {
    id: 'BANKEX',
    label: 'BANKEX',
    exchange: 'BSE',
    instrumentKey: 'BSE_INDEX|BANKEX',
    step: 100,
    lotSize: 30,
    expiries: [],
  },
};

export const SYMBOL_LIST: SymbolConfig[] = Object.values(SYMBOLS);

function getEnvApiBase(): string {
  const raw = import.meta.env.VITE_UPSTOX_API_BASE as string | undefined;
  return normalizeApiBase(raw?.trim() || '/api/upstox');
}

function getEnvAccessToken(): string {
  const raw = import.meta.env.VITE_UPSTOX_ACCESS_TOKEN as string | undefined;
  return raw?.trim() || '';
}

function normalizeApiBase(apiBase: string): string {
  const trimmed = apiBase.trim() || '/api/upstox';
  return trimmed.replace(/\/+$/, '');
}

export const DEFAULT_UPSTOX_CONFIG: UpstoxConfig = {
  accessToken: getEnvAccessToken(),
  apiBase: getEnvApiBase(),
  pollIntervalMs: 3_000,
  rememberToken: false,
};

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function normalizePollInterval(ms: number | undefined, fallback: number): number {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return fallback;
  const rounded = Math.round(ms);
  if (rounded <= 0) return 0;
  return Math.max(MIN_POLL_INTERVAL_MS, rounded);
}

export function loadUpstoxConfig(): UpstoxConfig {
  const envApiBase = (import.meta.env.VITE_UPSTOX_API_BASE as string | undefined)?.trim();
  const envToken = getEnvAccessToken();

  let storedApiBase: string | undefined;
  let storedPollIntervalMs: number | undefined;
  let storedRememberToken = false;
  let storedToken = '';

  if (canUseStorage()) {
    try {
      const rawSettings = window.localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (rawSettings) {
        const parsed = JSON.parse(rawSettings) as Partial<UpstoxConfig>;
        if (typeof parsed.apiBase === 'string' && parsed.apiBase.trim()) {
          storedApiBase = normalizeApiBase(parsed.apiBase);
        }
        if (typeof parsed.pollIntervalMs === 'number' && Number.isFinite(parsed.pollIntervalMs)) {
          storedPollIntervalMs = normalizePollInterval(
            parsed.pollIntervalMs,
            DEFAULT_UPSTOX_CONFIG.pollIntervalMs,
          );
        }
        if (typeof parsed.rememberToken === 'boolean') {
          storedRememberToken = parsed.rememberToken;
        }
      }
      const sessionToken = window.sessionStorage?.getItem(STORAGE_SESSION_TOKEN_KEY) ?? '';
      const localToken = window.localStorage.getItem(STORAGE_LOCAL_TOKEN_KEY) ?? '';
      storedToken = sessionToken.trim() || localToken.trim();
    } catch {
      // Ignore storage access errors (private browsing / quota)
    }
  }

  return {
    apiBase: envApiBase ? normalizeApiBase(envApiBase) : storedApiBase ?? '/api/upstox',
    accessToken: envToken || storedToken,
    pollIntervalMs: storedPollIntervalMs ?? DEFAULT_UPSTOX_CONFIG.pollIntervalMs,
    rememberToken: storedRememberToken,
  };
}

export function saveUpstoxConfig(config: UpstoxConfig): void {
  if (!canUseStorage()) return;

  const normalized: UpstoxConfig = {
    accessToken: config.accessToken.trim(),
    apiBase: normalizeApiBase(config.apiBase),
    pollIntervalMs: normalizePollInterval(config.pollIntervalMs, DEFAULT_UPSTOX_CONFIG.pollIntervalMs),
    rememberToken: Boolean(config.rememberToken),
  };

  try {
    window.localStorage.setItem(
      STORAGE_SETTINGS_KEY,
      JSON.stringify({
        apiBase: normalized.apiBase,
        pollIntervalMs: normalized.pollIntervalMs,
        rememberToken: normalized.rememberToken,
      }),
    );

    if (normalized.accessToken) {
      if (normalized.rememberToken) {
        window.localStorage.setItem(STORAGE_LOCAL_TOKEN_KEY, normalized.accessToken);
        window.sessionStorage?.removeItem(STORAGE_SESSION_TOKEN_KEY);
      } else {
        window.sessionStorage?.setItem(STORAGE_SESSION_TOKEN_KEY, normalized.accessToken);
        window.localStorage.removeItem(STORAGE_LOCAL_TOKEN_KEY);
      }
    } else {
      window.localStorage.removeItem(STORAGE_LOCAL_TOKEN_KEY);
      window.sessionStorage?.removeItem(STORAGE_SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function clearUpstoxToken(): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.removeItem(STORAGE_LOCAL_TOKEN_KEY);
    window.sessionStorage?.removeItem(STORAGE_SESSION_TOKEN_KEY);
    const rawSettings = window.localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings) as Record<string, unknown>;
      parsed.rememberToken = false;
      window.localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(parsed));
    }
  } catch {
    // Ignore storage access errors
  }
}

// --- Upstox API v2 wire schemas ---

interface UpstoxEnvelope<T> {
  status: 'success' | 'error';
  data?: T;
  errors?: Array<{ errorCode?: string; message?: string }>;
  message?: string;
}

interface UpstoxContractItem {
  expiry: string;
  lot_size?: number;
  strike_price?: number;
  instrument_type?: 'CE' | 'PE';
  name?: string;
  exchange?: string;
  underlying_key?: string;
}

interface UpstoxMarketData {
  ltp?: number;
  volume?: number;
  oi?: number;
  close_price?: number;
  bid_price?: number;
  bid_qty?: number;
  ask_price?: number;
  ask_qty?: number;
  prev_oi?: number;
}

interface UpstoxOptionGreeks {
  vega?: number;
  theta?: number;
  gamma?: number;
  delta?: number;
  iv?: number;
  pop?: number;
}

interface UpstoxOptionLeg {
  instrument_key?: string;
  market_data?: UpstoxMarketData;
  option_greeks?: UpstoxOptionGreeks;
}

interface UpstoxOptionChainItem {
  expiry: string;
  pcr?: number;
  strike_price: number;
  underlying_key: string;
  underlying_spot_price: number;
  call_options?: UpstoxOptionLeg;
  put_options?: UpstoxOptionLeg;
}

interface UpstoxQuoteItem {
  last_price?: number;
  net_change?: number;
  ohlc?: {
    open?: number;
    high?: number;
    low?: number;
    close?: number;
  };
}

type UpstoxQuoteMap = Record<string, UpstoxQuoteItem>;

type UpstoxCandleTuple = [string, number, number, number, number, number, number];

interface UpstoxCandleData {
  candles?: UpstoxCandleTuple[];
}

interface ContractMeta {
  expiries: string[];
  lotSize: number;
  step: number;
  name?: string;
  exchange?: Exchange;
  fetchedAt: number;
}

export interface UpstoxConnectionTestResult {
  ok: boolean;
  message: string;
  expiries: string[];
  status: number | null;
}

class UpstoxApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null) {
    super(message);
    this.name = 'UpstoxApiError';
    this.status = status;
  }
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

function extractApiDetail(body: unknown): string {
  if (!body || typeof body !== 'object') return '';
  const obj = body as { errors?: Array<{ message?: string }>; message?: string };
  const firstMsg = obj.errors?.[0]?.message;
  if (typeof firstMsg === 'string' && firstMsg.trim()) return firstMsg.trim();
  if (typeof obj.message === 'string' && obj.message.trim()) return obj.message.trim();
  return '';
}

function formatHttpError(status: number, detail: string): string {
  if (status === 401) {
    return 'Upstox access token expired or invalid (401). Upstox tokens expire daily — generate a fresh token and reconnect.';
  }
  if (status === 403) {
    return 'Access forbidden by Upstox (403). Verify your app permissions and API plan for Option Chain & Market Quote access.';
  }
  if (status === 404) {
    const suffix = detail ? ` (${detail})` : '';
    return `Upstox endpoint or instrument not found (404). Check the instrument key format (e.g., NSE_INDEX|Nifty 50 or NSE_EQ|INE002A01018).${suffix}`;
  }
  if (status === 429) {
    return 'Upstox rate limit reached (429). Polling slowed or paused — retry shortly.';
  }
  if (status >= 500) {
    const suffix = detail ? `: ${detail}` : '';
    return `Upstox API server error (${status})${suffix}. Please retry in a moment.`;
  }
  return detail ? `Upstox API error (${status}): ${detail}` : `Upstox API request failed (${status}).`;
}

function formatClockTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatIsoCandleTime(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    const timeMatch = /T(\d{2}:\d{2})/.exec(isoTimestamp);
    return timeMatch ? timeMatch[1] : isoTimestamp;
  }
  return formatClockTime(parsed);
}

function finiteOr(value: number | undefined, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function optionalFinite(value: number | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function mapOptionLeg(leg?: UpstoxOptionLeg): RawSideData {
  const md = leg?.market_data;
  const g = leg?.option_greeks;

  const oi = finiteOr(md?.oi, 0);
  const prevOi = finiteOr(md?.prev_oi, 0);
  const ltp = finiteOr(md?.ltp, 0);
  const closePrice = finiteOr(md?.close_price, 0);

  return {
    oi,
    chgOi: oi - prevOi,
    volume: finiteOr(md?.volume, 0),
    iv: finiteOr(g?.iv, 0),
    ltp,
    netChg: ltp - closePrice,
    greeks: g
      ? {
          delta: finiteOr(g.delta, 0),
          gamma: finiteOr(g.gamma, 0),
          theta: finiteOr(g.theta, 0),
          vega: finiteOr(g.vega, 0),
        }
      : undefined,
    bidPrice: optionalFinite(md?.bid_price),
    askPrice: optionalFinite(md?.ask_price),
    bidQty: optionalFinite(md?.bid_qty),
    askQty: optionalFinite(md?.ask_qty),
    pop: optionalFinite(g?.pop),
    instrumentKey: leg?.instrument_key,
  };
}

function inferStepFromNumbers(values: number[], fallback: number): number {
  const uniqueSorted = Array.from(new Set(values.filter((v) => Number.isFinite(v) && v > 0))).sort(
    (a, b) => a - b,
  );
  let minGap = Number.POSITIVE_INFINITY;
  for (let i = 1; i < uniqueSorted.length; i++) {
    const gap = Math.round((uniqueSorted[i] - uniqueSorted[i - 1]) * 10000) / 10000;
    if (gap > 0 && gap < minGap) {
      minGap = gap;
    }
  }
  return Number.isFinite(minGap) ? minGap : fallback;
}

function parseExchange(rawExchange: string | undefined, instrumentKey: string): Exchange {
  const upper = (rawExchange ?? '').toUpperCase();
  if (upper.startsWith('BSE') || instrumentKey.toUpperCase().startsWith('BSE')) {
    return 'BSE';
  }
  return 'NSE';
}

async function upstoxGet<T>(
  apiBase: string,
  accessToken: string,
  path: string,
  signal?: AbortSignal,
): Promise<T> {
  const base = normalizeApiBase(apiBase);
  const url = `${base}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken.trim()}`,
        Accept: 'application/json',
      },
      signal,
    });
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw new UpstoxApiError(
      `Network or CORS error reaching Upstox API (${base}). Ensure the Vite dev proxy (/api/upstox) is running or check your connection.`,
      null,
    );
  }

  let body: UpstoxEnvelope<T> | null = null;
  try {
    body = (await response.json()) as UpstoxEnvelope<T>;
  } catch {
    body = null;
  }

  if (!response.ok) {
    const detail = extractApiDetail(body);
    throw new UpstoxApiError(formatHttpError(response.status, detail), response.status);
  }

  if (!body || body.status !== 'success' || body.data === undefined) {
    const detail = extractApiDetail(body);
    throw new UpstoxApiError(
      detail ? `Upstox returned an unsuccessful response: ${detail}` : 'Upstox returned an empty or invalid response.',
      response.status,
    );
  }

  return body.data;
}

async function fetchOptionContracts(
  config: UpstoxConfig,
  instrumentKey: string,
  fallbackStep: number,
  fallbackLotSize: number,
  signal?: AbortSignal,
): Promise<ContractMeta> {
  const encodedKey = encodeURIComponent(instrumentKey);
  const items = await upstoxGet<UpstoxContractItem[]>(
    config.apiBase,
    config.accessToken,
    `/v2/option/contract?instrument_key=${encodedKey}`,
    signal,
  );

  if (!Array.isArray(items) || items.length === 0) {
    throw new UpstoxApiError(
      `No option contracts found for "${instrumentKey}". Verify the underlying supports NSE/BSE options on Upstox.`,
      404,
    );
  }

  const expirySet = new Set<string>();
  const strikes: number[] = [];
  let lotSize = fallbackLotSize;
  let name: string | undefined;
  let rawExchange: string | undefined;

  for (const item of items) {
    if (typeof item.expiry === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.expiry)) {
      expirySet.add(item.expiry);
    }
    if (typeof item.strike_price === 'number' && Number.isFinite(item.strike_price)) {
      strikes.push(item.strike_price);
    }
    if (lotSize === fallbackLotSize && typeof item.lot_size === 'number' && item.lot_size > 0) {
      lotSize = item.lot_size;
    }
    if (!name && typeof item.name === 'string' && item.name.trim()) {
      name = item.name.trim();
    }
    if (!rawExchange && typeof item.exchange === 'string' && item.exchange.trim()) {
      rawExchange = item.exchange.trim();
    }
  }

  const expiries = Array.from(expirySet).sort();
  if (expiries.length === 0) {
    throw new UpstoxApiError(`No active expiry dates returned for "${instrumentKey}".`, null);
  }

  return {
    expiries,
    lotSize,
    step: inferStepFromNumbers(strikes, fallbackStep),
    name,
    exchange: parseExchange(rawExchange, instrumentKey),
    fetchedAt: Date.now(),
  };
}

async function fetchOptionChain(
  config: UpstoxConfig,
  instrumentKey: string,
  expiryDate: string,
  signal?: AbortSignal,
): Promise<{ spot: number | null; rows: RawOptionRow[] }> {
  const encodedKey = encodeURIComponent(instrumentKey);
  const encodedExpiry = encodeURIComponent(expiryDate);
  const items = await upstoxGet<UpstoxOptionChainItem[]>(
    config.apiBase,
    config.accessToken,
    `/v2/option/chain?instrument_key=${encodedKey}&expiry_date=${encodedExpiry}`,
    signal,
  );

  if (!Array.isArray(items) || items.length === 0) {
    throw new UpstoxApiError(
      `Empty option chain returned for ${instrumentKey} (${expiryDate}).`,
      null,
    );
  }

  let spot: number | null = null;
  const rows: RawOptionRow[] = [];

  for (const item of items) {
    if (typeof item.strike_price !== 'number' || !Number.isFinite(item.strike_price)) continue;
    if (
      spot === null &&
      typeof item.underlying_spot_price === 'number' &&
      Number.isFinite(item.underlying_spot_price) &&
      item.underlying_spot_price > 0
    ) {
      spot = item.underlying_spot_price;
    }

    rows.push({
      strike: item.strike_price,
      call: mapOptionLeg(item.call_options),
      put: mapOptionLeg(item.put_options),
    });
  }

  if (rows.length === 0) {
    throw new UpstoxApiError(
      `No valid strike rows returned for ${instrumentKey} (${expiryDate}).`,
      null,
    );
  }

  return { spot, rows };
}

async function fetchSpotQuote(
  config: UpstoxConfig,
  instrumentKey: string,
  signal?: AbortSignal,
): Promise<{ lastPrice: number | null; prevClose: number | null }> {
  const encodedKey = encodeURIComponent(instrumentKey);
  const quoteMap = await upstoxGet<UpstoxQuoteMap>(
    config.apiBase,
    config.accessToken,
    `/v2/market-quote/quotes?instrument_key=${encodedKey}`,
    signal,
  );

  const normalizedKey = instrumentKey.replace('|', ':');
  const quote = quoteMap[normalizedKey] ?? Object.values(quoteMap)[0];
  if (!quote) {
    return { lastPrice: null, prevClose: null };
  }

  const lastPrice =
    typeof quote.last_price === 'number' && Number.isFinite(quote.last_price) && quote.last_price > 0
      ? quote.last_price
      : null;
  const netChange =
    typeof quote.net_change === 'number' && Number.isFinite(quote.net_change)
      ? quote.net_change
      : null;
  const ohlcClose =
    typeof quote.ohlc?.close === 'number' && Number.isFinite(quote.ohlc.close) && quote.ohlc.close > 0
      ? quote.ohlc.close
      : null;

  const prevClose =
    lastPrice !== null && netChange !== null
      ? Math.round((lastPrice - netChange) * 100) / 100
      : ohlcClose;

  return { lastPrice, prevClose };
}

async function fetchIntradayCandles(
  config: UpstoxConfig,
  instrumentKey: string,
  signal?: AbortSignal,
): Promise<PriceBar[]> {
  try {
    const encodedKey = encodeURIComponent(instrumentKey);
    const data = await upstoxGet<UpstoxCandleData>(
      config.apiBase,
      config.accessToken,
      `/v2/historical-candle/intraday/${encodedKey}/1minute`,
      signal,
    );

    const rawCandles = data?.candles;
    if (!Array.isArray(rawCandles) || rawCandles.length === 0) {
      return [];
    }

    // Upstox returns newest-first -> reverse to chronological order
    const chronological = [...rawCandles].reverse();
    const bars: PriceBar[] = [];

    for (const c of chronological) {
      if (!Array.isArray(c) || c.length < 6) continue;
      const [ts, open, high, low, close, volume] = c;
      if (
        typeof open !== 'number' ||
        typeof high !== 'number' ||
        typeof low !== 'number' ||
        typeof close !== 'number' ||
        !Number.isFinite(close)
      ) {
        continue;
      }
      bars.push({
        time: formatIsoCandleTime(ts),
        open,
        high,
        low,
        close,
        volume: finiteOr(volume, 0),
      });
    }

    return bars.length > 375 ? bars.slice(-375) : bars;
  } catch (err) {
    if (isAbortError(err)) throw err;
    // Gracefully degrade when intraday candles are unavailable (closed/holiday/404)
    return [];
  }
}

/**
 * Validates an Upstox config by calling `/v2/option/contract` for the provided instrument key.
 */
export async function testUpstoxConnection(
  config: UpstoxConfig,
  instrumentKey: string = SYMBOLS.NIFTY.instrumentKey,
): Promise<UpstoxConnectionTestResult> {
  const token = config.accessToken.trim();
  if (!token) {
    return {
      ok: false,
      message: 'Please enter your Upstox access token first.',
      expiries: [],
      status: null,
    };
  }

  try {
    const meta = await fetchOptionContracts(
      { ...config, accessToken: token, apiBase: normalizeApiBase(config.apiBase) },
      instrumentKey,
      SYMBOLS.NIFTY.step,
      SYMBOLS.NIFTY.lotSize,
    );
    return {
      ok: true,
      message: `Connected to Upstox. Found ${meta.expiries.length} active expiries for ${instrumentKey}.`,
      expiries: meta.expiries,
      status: 200,
    };
  } catch (err) {
    if (err instanceof UpstoxApiError) {
      return {
        ok: false,
        message: err.message,
        expiries: [],
        status: err.status,
      };
    }
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Unable to reach Upstox API.',
      expiries: [],
      status: null,
    };
  }
}

export class UpstoxMarketFeed implements MarketFeedProvider {
  private config: UpstoxConfig;
  private activeSymbol: SymbolId = 'NIFTY';
  private activeExpiry = '';
  private customInstrumentKey: string | null = null;
  private customLabel: string | null = null;
  private paused = false;
  private snapshot: OptionChainSnapshot | null = null;
  private state: FeedState;

  private snapshotListeners = new Set<SnapshotListener>();
  private stateListeners = new Set<FeedStateListener>();

  private contractCache = new Map<string, ContractMeta>();
  private candles: PriceBar[] = [];
  private lastCandlesFetchAt = 0;
  private lastCandlesKey = '';
  private shiftEvents: ShiftEvent[] = [];
  private lastShiftContextKey = '';

  private timerId: ReturnType<typeof setInterval> | null = null;
  private abortController: AbortController | null = null;
  private requestEpoch = 0;

  constructor(initialConfig?: UpstoxConfig) {
    this.config = initialConfig ? { ...initialConfig } : loadUpstoxConfig();
    this.state = {
      status: this.config.accessToken.trim() ? 'connecting' : 'unconfigured',
      error: null,
      lastErrorCode: null,
      expiries: [],
      isFetching: false,
      lastUpdatedAt: null,
      sourceLabel: this.resolveSourceLabel(),
    };
  }

  private resolveInstrumentKey(): string {
    return this.customInstrumentKey ?? SYMBOLS[this.activeSymbol].instrumentKey;
  }

  private resolveSourceLabel(): string {
    if (this.customInstrumentKey) {
      return this.customLabel || this.customInstrumentKey;
    }
    return SYMBOLS[this.activeSymbol].label;
  }

  private emitSnapshot(): void {
    for (const listener of this.snapshotListeners) {
      listener(this.snapshot);
    }
  }

  private emitState(): void {
    const copy: FeedState = { ...this.state, expiries: [...this.state.expiries] };
    for (const listener of this.stateListeners) {
      listener(copy);
    }
  }

  private updateState(patch: Partial<FeedState>): void {
    this.state = { ...this.state, ...patch };
    this.emitState();
  }

  private stopTimer(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private startTimer(): void {
    this.stopTimer();
    if (
      this.paused ||
      !this.config.accessToken.trim() ||
      this.snapshotListeners.size === 0 ||
      this.config.pollIntervalMs <= 0
    ) {
      return;
    }
    const interval = Math.max(MIN_POLL_INTERVAL_MS, this.config.pollIntervalMs);
    this.timerId = setInterval(() => {
      if (!this.paused && !this.state.isFetching && this.config.accessToken.trim()) {
        void this.refreshNow();
      }
    }, interval);
  }

  private cancelInFlight(): void {
    this.requestEpoch += 1;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  configure(partial: Partial<UpstoxConfig>): void {
    const prevBase = this.config.apiBase;
    const prevToken = this.config.accessToken;

    const next: UpstoxConfig = {
      accessToken: partial.accessToken !== undefined ? partial.accessToken.trim() : this.config.accessToken,
      apiBase: partial.apiBase !== undefined ? normalizeApiBase(partial.apiBase) : this.config.apiBase,
      pollIntervalMs:
        partial.pollIntervalMs !== undefined
          ? normalizePollInterval(partial.pollIntervalMs, this.config.pollIntervalMs)
          : this.config.pollIntervalMs,
      rememberToken:
        partial.rememberToken !== undefined ? Boolean(partial.rememberToken) : this.config.rememberToken,
    };

    this.config = next;
    saveUpstoxConfig(next);

    if (next.apiBase !== prevBase || next.accessToken !== prevToken) {
      this.contractCache.clear();
      this.candles = [];
      this.lastCandlesFetchAt = 0;
    }

    this.cancelInFlight();

    if (!next.accessToken) {
      this.stopTimer();
      this.snapshot = null;
      this.shiftEvents = [];
      this.updateState({
        status: 'unconfigured',
        error: null,
        lastErrorCode: null,
        expiries: [],
        isFetching: false,
        lastUpdatedAt: null,
        sourceLabel: this.resolveSourceLabel(),
      });
      this.emitSnapshot();
      return;
    }

    this.paused = false;
    this.updateState({
      status: 'connecting',
      error: null,
      lastErrorCode: null,
      isFetching: false,
      sourceLabel: this.resolveSourceLabel(),
    });
    this.startTimer();
    void this.refreshNow();
  }

  getConfig(): UpstoxConfig {
    return { ...this.config };
  }

  getState(): FeedState {
    return { ...this.state, expiries: [...this.state.expiries] };
  }

  getSnapshot(): OptionChainSnapshot | null {
    return this.snapshot;
  }

  subscribe(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    if (this.snapshot !== null) {
      listener(this.snapshot);
    }
    if (!this.paused && this.config.accessToken.trim()) {
      this.startTimer();
      if (this.snapshot === null && !this.state.isFetching) {
        void this.refreshNow();
      }
    }
    return () => {
      this.snapshotListeners.delete(listener);
      if (this.snapshotListeners.size === 0) {
        this.stopTimer();
      }
    };
  }

  subscribeState(listener: FeedStateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.getState());
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  selectSymbol(symbol: SymbolId, expiry?: string): void {
    this.cancelInFlight();
    this.activeSymbol = symbol;
    this.customInstrumentKey = null;
    this.customLabel = null;
    this.activeExpiry = expiry?.trim() || '';
    this.candles = [];
    this.lastCandlesFetchAt = 0;
    this.shiftEvents = [];
    this.lastShiftContextKey = '';
    this.snapshot = null;
    this.emitSnapshot();

    const cached = this.contractCache.get(this.resolveInstrumentKey());
    if (cached && !this.activeExpiry) {
      this.activeExpiry = cached.expiries[0] ?? '';
    }

    if (!this.config.accessToken.trim()) {
      this.updateState({
        status: 'unconfigured',
        error: null,
        lastErrorCode: null,
        expiries: cached?.expiries ?? [],
        isFetching: false,
        sourceLabel: this.resolveSourceLabel(),
      });
      return;
    }

    this.updateState({
      status: this.paused ? 'paused' : 'connecting',
      error: null,
      lastErrorCode: null,
      expiries: cached?.expiries ?? [],
      isFetching: false,
      sourceLabel: this.resolveSourceLabel(),
    });

    if (!this.paused) {
      this.startTimer();
      void this.refreshNow();
    }
  }

  selectExpiry(expiry: string): void {
    const trimmed = expiry.trim();
    if (!trimmed || trimmed === this.activeExpiry) return;

    this.cancelInFlight();
    this.activeExpiry = trimmed;
    this.shiftEvents = [];
    this.lastShiftContextKey = '';
    this.snapshot = null;
    this.emitSnapshot();

    if (!this.config.accessToken.trim()) {
      this.updateState({ status: 'unconfigured', error: null, lastErrorCode: null, isFetching: false });
      return;
    }

    this.updateState({
      status: this.paused ? 'paused' : 'connecting',
      error: null,
      lastErrorCode: null,
      isFetching: false,
    });

    if (!this.paused) {
      void this.refreshNow();
    }
  }

  setCustomInstrumentKey(instrumentKey: string | null, label?: string): void {
    const trimmed = instrumentKey?.trim() || null;
    this.cancelInFlight();
    this.customInstrumentKey = trimmed;
    this.customLabel = trimmed ? label?.trim() || trimmed : null;
    this.activeExpiry = '';
    this.candles = [];
    this.lastCandlesFetchAt = 0;
    this.shiftEvents = [];
    this.lastShiftContextKey = '';
    this.snapshot = null;
    this.emitSnapshot();

    const cached = this.contractCache.get(this.resolveInstrumentKey());
    if (cached) {
      this.activeExpiry = cached.expiries[0] ?? '';
    }

    if (!this.config.accessToken.trim()) {
      this.updateState({
        status: 'unconfigured',
        error: null,
        lastErrorCode: null,
        expiries: cached?.expiries ?? [],
        isFetching: false,
        sourceLabel: this.resolveSourceLabel(),
      });
      return;
    }

    this.updateState({
      status: this.paused ? 'paused' : 'connecting',
      error: null,
      lastErrorCode: null,
      expiries: cached?.expiries ?? [],
      isFetching: false,
      sourceLabel: this.resolveSourceLabel(),
    });

    if (!this.paused) {
      this.startTimer();
      void this.refreshNow();
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.stopTimer();
      if (this.config.accessToken.trim()) {
        this.updateState({ status: 'paused' });
      }
    } else if (this.config.accessToken.trim()) {
      this.updateState({ status: this.snapshot ? 'live' : 'connecting', error: null, lastErrorCode: null });
      this.startTimer();
      void this.refreshNow();
    }
  }

  isPaused(): boolean {
    return this.paused;
  }

  async refreshNow(): Promise<void> {
    if (!this.config.accessToken.trim()) {
      this.updateState({
        status: 'unconfigured',
        error: null,
        lastErrorCode: null,
        isFetching: false,
      });
      return;
    }

    this.cancelInFlight();
    const epoch = this.requestEpoch;
    const controller = new AbortController();
    this.abortController = controller;
    const { signal } = controller;

    const instrumentKey = this.resolveInstrumentKey();
    const baseSymbol = SYMBOLS[this.activeSymbol];
    const isCustom = this.customInstrumentKey !== null;

    this.updateState({
      isFetching: true,
      status: this.snapshot ? this.state.status : 'connecting',
      sourceLabel: this.resolveSourceLabel(),
    });

    try {
      // 1. Contract expiries & lot size (cached 5 min per instrument key)
      let contractMeta = this.contractCache.get(instrumentKey);
      if (!contractMeta || Date.now() - contractMeta.fetchedAt > CONTRACT_CACHE_TTL_MS) {
        contractMeta = await fetchOptionContracts(
          this.config,
          instrumentKey,
          baseSymbol.step,
          baseSymbol.lotSize,
          signal,
        );
        if (epoch !== this.requestEpoch) return;
        this.contractCache.set(instrumentKey, contractMeta);
      }

      const resolvedExpiry =
        this.activeExpiry && contractMeta.expiries.includes(this.activeExpiry)
          ? this.activeExpiry
          : contractMeta.expiries[0];
      this.activeExpiry = resolvedExpiry;

      // 2. Option chain + Spot quote + Throttled 1-min intraday candles
      const needCandles =
        this.lastCandlesKey !== instrumentKey ||
        this.candles.length === 0 ||
        Date.now() - this.lastCandlesFetchAt >= CANDLE_REFRESH_INTERVAL_MS;

      const chainPromise = fetchOptionChain(this.config, instrumentKey, resolvedExpiry, signal);
      const quotePromise = fetchSpotQuote(this.config, instrumentKey, signal).catch((err: unknown) => {
        if (isAbortError(err)) throw err;
        if (err instanceof UpstoxApiError && (err.status === 401 || err.status === 403)) throw err;
        return { lastPrice: null, prevClose: null };
      });
      const candlesPromise = needCandles
        ? fetchIntradayCandles(this.config, instrumentKey, signal)
        : Promise.resolve(this.candles);

      const [chainData, quoteData, candleBars] = await Promise.all([
        chainPromise,
        quotePromise,
        candlesPromise,
      ]);
      if (epoch !== this.requestEpoch) return;

      if (needCandles) {
        this.candles = candleBars;
        this.lastCandlesFetchAt = Date.now();
        this.lastCandlesKey = instrumentKey;
      }

      const spot = chainData.spot ?? quoteData.lastPrice;
      if (spot === null || !Number.isFinite(spot) || spot <= 0) {
        throw new UpstoxApiError(
          `Upstox did not return a valid underlying spot price for "${instrumentKey}".`,
          null,
        );
      }
      const prevClose = quoteData.prevClose ?? spot;

      const resolvedConfig: SymbolConfig = {
        id: this.activeSymbol,
        label: isCustom ? this.customLabel || contractMeta.name || instrumentKey : baseSymbol.label,
        exchange: isCustom ? contractMeta.exchange ?? baseSymbol.exchange : baseSymbol.exchange,
        instrumentKey,
        step: contractMeta.step,
        lotSize: contractMeta.lotSize,
        expiries: contractMeta.expiries,
      };

      const contextKey = `${instrumentKey}::${resolvedExpiry}`;
      const prevSameContext =
        this.snapshot !== null && this.lastShiftContextKey === contextKey ? this.snapshot : undefined;

      let nextSnapshot = computeSummaryAndFlags(
        resolvedConfig,
        resolvedExpiry,
        spot,
        prevClose,
        chainData.rows,
        prevSameContext,
        {
          shiftEvents: prevSameContext ? this.shiftEvents : [],
          priceHistory: candleBars,
        },
      );

      // Genuine real-time shift detection between consecutive live polls
      if (prevSameContext) {
        const prevSupport = prevSameContext.summary.support.strike;
        const nextSupport = nextSnapshot.summary.support.strike;
        const prevResistance = prevSameContext.summary.resistance.strike;
        const nextResistance = nextSnapshot.summary.resistance.strike;

        if (nextSupport !== prevSupport || nextResistance !== prevResistance) {
          const nowTime = formatClockTime(new Date());
          const added: ShiftEvent[] = [];
          if (nextSupport !== prevSupport) {
            added.push({
              side: 'S',
              tag: nextSupport > prevSupport ? 'SFB' : 'SFT',
              fromStrike: prevSupport,
              toStrike: nextSupport,
              time: nowTime,
            });
          }
          if (nextResistance !== prevResistance) {
            added.push({
              side: 'R',
              tag: nextResistance > prevResistance ? 'SFB' : 'SFT',
              fromStrike: prevResistance,
              toStrike: nextResistance,
              time: nowTime,
            });
          }
          this.shiftEvents = [...added, ...this.shiftEvents].slice(0, 12);
          nextSnapshot = {
            ...nextSnapshot,
            summary: {
              ...nextSnapshot.summary,
              shiftEvents: this.shiftEvents,
            },
          };
        }
      } else {
        this.shiftEvents = [];
        this.lastShiftContextKey = contextKey;
      }

      this.snapshot = nextSnapshot;
      this.abortController = null;
      this.updateState({
        status: this.paused ? 'paused' : 'live',
        error: null,
        lastErrorCode: null,
        expiries: contractMeta.expiries,
        isFetching: false,
        lastUpdatedAt: nextSnapshot.summary.updatedAt,
        sourceLabel: resolvedConfig.label,
      });
      this.emitSnapshot();
    } catch (err) {
      if (isAbortError(err) || epoch !== this.requestEpoch) {
        return;
      }

      this.abortController = null;
      const status = err instanceof UpstoxApiError ? err.status : null;
      const message =
        err instanceof Error ? err.message : 'Unexpected error while fetching Upstox option chain.';

      // Halt polling on expired/invalid token or rate limit to avoid hammering the API
      if (status === 401 || status === 403 || status === 429) {
        this.stopTimer();
      }

      this.updateState({
        status: 'error',
        error: message,
        lastErrorCode: status,
        isFetching: false,
      });
    }
  }

  disconnect(): void {
    this.stopTimer();
    this.cancelInFlight();
    if (this.state.isFetching) {
      this.updateState({ isFetching: false });
    }
  }
}

export const upstoxFeed = new UpstoxMarketFeed();
