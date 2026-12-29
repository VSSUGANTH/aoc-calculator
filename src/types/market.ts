export type Exchange = 'NSE' | 'BSE' | 'MCX';

export type SymbolId =
  | 'NIFTY'
  | 'BANKNIFTY'
  | 'FINNIFTY'
  | 'MIDCPNIFTY'
  | 'SENSEX'
  | 'BANKEX'
  | 'CRUDEOIL';

export type FlashDir = 'up' | 'down' | 'none';

export type PcrBias =
  | 'Bullish'
  | 'Slightly Bullish'
  | 'Neutral'
  | 'Slightly Bearish'
  | 'Bearish';

export type LevelStatus = 'Strong' | 'WTT' | 'WTB';

export type HeatTier = 'highest' | 'second' | 'near75' | 'none';

export interface Greeks {
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
}

export interface GreeksSummaryRow {
  label: 'IV' | 'Delta' | 'Vega' | 'Gamma' | 'Theta';
  call: number;
  put: number;
  diff: number;
  decimals: number;
  suffix?: string;
}

export interface ShiftEvent {
  side: 'S' | 'R';
  tag: 'SFB' | 'SFT';
  fromStrike: number;
  toStrike: number;
  time: string;
}

export interface PriceBar {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SymbolConfig {
  id: SymbolId;
  label: string;
  exchange: Exchange;
  step: number;
  lotSize: number;
  baseSpot: number;
  baseIv: number;
  strikesEachSide: number;
  expiries: string[];
}

export interface RawSideData {
  oi: number;
  chgOi: number;
  volume: number;
  iv: number;
  ltp: number;
  netChg: number;
}

export interface RawOptionRow {
  strike: number;
  call: RawSideData;
  put: RawSideData;
}

export interface SideData {
  oi: number;
  chgOi: number;
  volume: number;
  iv: number;
  ltp: number;
  netChg: number;
  timeValue: number;
  intrinsicValue: number;
  greeks: Greeks;
  reversalPrice: number;
  breakEven: number;
  oiStrengthPct: number;
  oiPctOfMax: number;
  chgOiPctOfMax: number;
  volPctOfMax: number;
  oiHeat: HeatTier;
  chgOiHeat: HeatTier;
  volHeat: HeatTier;
  oiDir: FlashDir;
  chgOiDir: FlashDir;
  volDir: FlashDir;
  ltpDir: FlashDir;
  ivDir: FlashDir;
  tickSeq: number;
}

export interface OptionRow {
  strike: number;
  call: SideData;
  put: SideData;
  pcrOi: number;
  pcrChgOi: number;
  isATM: boolean;
  callIsITM: boolean;
  putIsITM: boolean;
  isHighestCallOI: boolean;
  isSecondCallOI: boolean;
  isHighestPutOI: boolean;
  isSecondPutOI: boolean;
  isHighestCallVol: boolean;
  isSecondCallVol: boolean;
  isHighestPutVol: boolean;
  isSecondPutVol: boolean;
}

export interface LevelInfo {
  strike: number;
  primaryValue: number;
  secondaryStrike: number;
  secondaryValue: number;
  strengthPct: number;
  status: LevelStatus;
}

export interface ChainSummary {
  spot: number;
  prevClose: number;
  spotChange: number;
  spotChangePct: number;
  spotDir: FlashDir;
  futurePrice: number;
  futureBasis: number;
  pcrOi: number;
  pcrChgOi: number;
  pcrVol: number;
  cprVol: number;
  pcrBias: PcrBias;
  maxPain: number;
  atmStrike: number;
  atmIv: number;
  totalCallOi: number;
  totalPutOi: number;
  totalCallChgOi: number;
  totalPutChgOi: number;
  totalCallVol: number;
  totalPutVol: number;
  gex: number;
  nearSpotCallTv: number;
  nearSpotPutTv: number;
  tvCallPct: number;
  ltpCallPct: number;
  ltpPutPct: number;
  tvPutPct: number;
  greeksSummary: GreeksSummaryRow[];
  shiftEvents: ShiftEvent[];
  priceHistory: PriceBar[];
  support: LevelInfo;
  resistance: LevelInfo;
  sentimentScore: number;
  sentimentLabel: string;
  updatedAt: number;
  tickCount: number;
}

export interface OptionChainSnapshot {
  symbol: SymbolId;
  expiry: string;
  config: SymbolConfig;
  summary: ChainSummary;
  rows: OptionRow[];
}

export interface ManualReversalInput {
  spot: number;
  strike: number;
  step: number;
  callLtp: number;
  putLtp: number;
  callOi: number;
  putOi: number;
  iv: number;
  dte?: number;
}

export interface ManualReversalResult {
  eos: number;
  eor: number;
  callBreakEven: number;
  putBreakEven: number;
  reversalZone: {
    low: number;
    high: number;
    midpoint: number;
  };
  dominantSide: 'Call Writers (Resistance)' | 'Put Writers (Support)' | 'Balanced';
  strengthPct: number;
  pcrAtStrike: number;
  impliedMove: number;
  explanation: string[];
}

export type SnapshotListener = (snapshot: OptionChainSnapshot) => void;

export interface MarketFeedProvider {
  getSnapshot(symbol?: SymbolId, expiry?: string): OptionChainSnapshot;
  subscribe(listener: SnapshotListener): () => void;
  setPaused(paused: boolean): void;
  isPaused(): boolean;
  triggerTick(): void;
  disconnect(): void;
}
