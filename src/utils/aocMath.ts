import type {
  ChainSummary,
  FlashDir,
  Greeks,
  GreeksSummaryRow,
  HeatTier,
  LevelInfo,
  LevelStatus,
  ManualReversalInput,
  ManualReversalResult,
  OptionChainSnapshot,
  OptionRow,
  PcrBias,
  PriceBar,
  RawOptionRow,
  ShiftEvent,
  SideData,
  SymbolConfig,
} from '../types/market';

const inrFormatters = new Map<number, Intl.NumberFormat>();
const numFormatters = new Map<number, Intl.NumberFormat>();

function getInrFormatter(decimals: number): Intl.NumberFormat {
  let fmt = inrFormatters.get(decimals);
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    inrFormatters.set(decimals, fmt);
  }
  return fmt;
}

function getNumFormatter(decimals: number): Intl.NumberFormat {
  let fmt = numFormatters.get(decimals);
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    numFormatters.set(decimals, fmt);
  }
  return fmt;
}

function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function diffDir(next: number, prev: number | undefined): FlashDir {
  if (prev === undefined) return 'none';
  const delta = next - prev;
  if (Math.abs(delta) < 1e-6) return 'none';
  return delta > 0 ? 'up' : 'down';
}

function safeSignedRatio(numerator: number, denominator: number): number {
  if (Math.abs(denominator) < 1e-6) {
    if (numerator > 0) return 9.99;
    if (numerator < 0) return -9.99;
    return 0;
  }
  return round(clamp(numerator / denominator, -9.99, 9.99), 2);
}

/**
 * Standard normal PDF for Black-Scholes Greeks.
 */
function normalPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/**
 * Standard normal CDF (Abramowitz & Stegun approximation) for Black-Scholes pricing & Greeks.
 */
export function normalCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * absX);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-absX * absX);
  return 0.5 * (1 + sign * y);
}

/**
 * Computes Black-Scholes Greeks:
 * - delta: call ∈ (0, 1), put ∈ (-1, 0)
 * - gamma: change in delta per 1 unit move in underlying
 * - theta: calendar-day time decay (per day)
 * - vega: change in option price per 1% IV move
 */
export function computeBlackScholesGreeks(
  spot: number,
  strike: number,
  timeYears: number,
  rate: number,
  vol: number,
  type: 'call' | 'put',
): Greeks {
  if (spot <= 0 || strike <= 0) {
    return { delta: 0, gamma: 0, theta: 0, vega: 0 };
  }

  const safeVol = Math.max(0.05, vol);
  const safeT = Math.max(1 / 3650, timeYears);
  const sqrtT = Math.sqrt(safeT);
  const d1 = (Math.log(spot / strike) + (rate + 0.5 * safeVol * safeVol) * safeT) / (safeVol * sqrtT);
  const d2 = d1 - safeVol * sqrtT;
  const pdfD1 = normalPdf(d1);
  const discount = Math.exp(-rate * safeT);

  const delta = type === 'call' ? normalCdf(d1) : normalCdf(d1) - 1;
  const gamma = pdfD1 / (spot * safeVol * sqrtT);
  const vega = (spot * pdfD1 * sqrtT) / 100;
  const thetaAnnual =
    type === 'call'
      ? -(spot * pdfD1 * safeVol) / (2 * sqrtT) - rate * strike * discount * normalCdf(d2)
      : -(spot * pdfD1 * safeVol) / (2 * sqrtT) + rate * strike * discount * normalCdf(-d2);
  const theta = thetaAnnual / 365;

  return {
    delta: round(delta, 4),
    gamma: round(gamma, 6),
    theta: round(theta, 2),
    vega: round(vega, 2),
  };
}

/**
 * Formats a number in INR with Indian digit grouping (e.g., ₹24,250.50).
 */
export function formatINR(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '—';
  return getInrFormatter(decimals).format(value);
}

/**
 * Formats net Gamma Exposure in Crores INR (e.g., +₹142.5 Cr or -₹84.2 Cr).
 */
export function formatGex(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}₹${getNumFormatter(1).format(Math.abs(value))} Cr`;
}

/**
 * Formats a plain number using Indian digit grouping (e.g., 1,24,500).
 */
export function formatNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '—';
  return getNumFormatter(decimals).format(value);
}

/**
 * Formats OI / volume in compact Indian notation (Cr, L, K).
 * Preserves sign for negative Change in OI values.
 */
export function formatCompactOI(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 1e7) {
    const scaled = abs / 1e7;
    return `${sign}${scaled >= 100 ? scaled.toFixed(0) : scaled >= 10 ? scaled.toFixed(1) : scaled.toFixed(2)}Cr`;
  }
  if (abs >= 1e5) {
    const scaled = abs / 1e5;
    return `${sign}${scaled >= 100 ? scaled.toFixed(0) : scaled >= 10 ? scaled.toFixed(1) : scaled.toFixed(2)}L`;
  }
  if (abs >= 1e3) {
    const scaled = abs / 1e3;
    return `${sign}${scaled >= 100 ? scaled.toFixed(0) : scaled >= 10 ? scaled.toFixed(1) : scaled.toFixed(2)}K`;
  }
  return `${sign}${Math.round(abs)}`;
}

/**
 * Formats a number with explicit leading + / - sign (e.g., +12.40, -3.15).
 */
export function formatSigned(value: number, decimals = 2, suffix = ''): string {
  if (!Number.isFinite(value)) return '—';
  const formatted = getNumFormatter(decimals).format(Math.abs(value));
  const prefix = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${prefix}${formatted}${suffix}`;
}

export function classifyPcrBias(pcr: number): PcrBias {
  if (pcr >= 1.25) return 'Bullish';
  if (pcr >= 1.05) return 'Slightly Bullish';
  if (pcr <= 0.72) return 'Bearish';
  if (pcr <= 0.92) return 'Slightly Bearish';
  return 'Neutral';
}

export function classifySentimentLabel(score: number): string {
  if (score >= 72) return 'Strong Bullish';
  if (score >= 58) return 'Bullish';
  if (score >= 43) return 'Neutral';
  if (score >= 28) return 'Bearish';
  return 'Strong Bearish';
}

function classifyLevelStatus(
  primaryStrike: number,
  secondaryStrike: number,
  strengthPct: number,
): LevelStatus {
  // AOC shifting rule: when the 2nd highest OI reaches >= 75% of the highest,
  // the level is considered Weak Towards Top (WTT) or Weak Towards Bottom (WTB).
  if (strengthPct >= 75 && secondaryStrike !== primaryStrike) {
    return secondaryStrike > primaryStrike ? 'WTT' : 'WTB';
  }
  return 'Strong';
}

function classifyHeatTier(
  value: number,
  firstValue: number,
  secondValue: number,
  isSecondStrike: boolean,
): HeatTier {
  if (firstValue <= 0 || value <= 0) return 'none';
  if (value >= firstValue) return 'highest';
  if (isSecondStrike && secondValue > 0) return 'second';
  if ((value / firstValue) * 100 >= 75) return 'near75';
  return 'none';
}

/**
 * Exact Max Pain computation: settlement strike minimizing total option writer payout.
 */
function computeMaxPain(rows: RawOptionRow[]): number {
  if (rows.length === 0) return 0;
  let bestStrike = rows[0].strike;
  let minPayout = Number.POSITIVE_INFINITY;

  for (let i = 0; i < rows.length; i++) {
    const candidate = rows[i].strike;
    let totalPayout = 0;

    for (let j = 0; j < rows.length; j++) {
      const r = rows[j];
      if (candidate > r.strike) {
        totalPayout += (candidate - r.strike) * r.call.oi;
      } else if (candidate < r.strike) {
        totalPayout += (r.strike - candidate) * r.put.oi;
      }
    }

    if (totalPayout < minPayout) {
      minPayout = totalPayout;
      bestStrike = candidate;
    }
  }

  return bestStrike;
}

/**
 * Computes Extension of Resistance (Call) & Extension of Support (Put) for a single strike
 * using time value, IV damping, and strike-level OI imbalance.
 */
function computeStrikeReversals(
  strike: number,
  spot: number,
  step: number,
  callLtp: number,
  putLtp: number,
  callOi: number,
  putOi: number,
  callIv: number,
  putIv: number,
): { callReversal: number; putReversal: number } {
  const callIntrinsic = Math.max(0, spot - strike);
  const putIntrinsic = Math.max(0, strike - spot);
  const callTimeValue = Math.max(callLtp - callIntrinsic, callLtp * 0.12);
  const putTimeValue = Math.max(putLtp - putIntrinsic, putLtp * 0.12);

  const clampedCallTv = Math.min(callTimeValue, step * 1.45);
  const clampedPutTv = Math.min(putTimeValue, step * 1.45);

  const oiTotal = Math.max(callOi + putOi, 1);
  // Positive when Put OI dominates (bullish tilt), negative when Call OI dominates (bearish tilt)
  const oiBalance = (putOi - callOi) / oiTotal;

  const callIvFactor = clamp(callIv / 100, 0.08, 0.65);
  const putIvFactor = clamp(putIv / 100, 0.08, 0.65);

  const callReversal = round(
    strike + clampedCallTv * (0.55 - 0.15 * oiBalance) + step * callIvFactor * 0.14,
    2,
  );
  const putReversal = round(
    strike - clampedPutTv * (0.55 + 0.15 * oiBalance) - step * putIvFactor * 0.14,
    2,
  );

  return { callReversal, putReversal };
}

function buildTopTwo(
  rows: RawOptionRow[],
  selector: (row: RawOptionRow) => number,
): {
  firstStrike: number;
  firstValue: number;
  secondStrike: number;
  secondValue: number;
} {
  let firstStrike = rows[0]?.strike ?? 0;
  let firstValue = -1;
  let secondStrike = rows[0]?.strike ?? 0;
  let secondValue = -1;

  for (const row of rows) {
    const val = selector(row);
    if (val > firstValue) {
      secondValue = firstValue;
      secondStrike = firstStrike;
      firstValue = val;
      firstStrike = row.strike;
    } else if (val > secondValue) {
      secondValue = val;
      secondStrike = row.strike;
    }
  }

  return {
    firstStrike,
    firstValue: Math.max(firstValue, 0),
    secondStrike,
    secondValue: Math.max(secondValue, 0),
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Formats an ISO YYYY-MM-DD expiry date into human display form (e.g., '2027-01-02' → '02 Jan 2027').
 */
export function formatExpiryDisplay(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = match[3];
  const month = MONTHS[monthIdx];
  if (!month) return isoDate;
  return `${day} ${month} ${year}`;
}

/**
 * Computes Days to Expiry (DTE) from an ISO YYYY-MM-DD expiry date relative to today (clamped >= 1).
 */
export function computeDteFromExpiry(expiryIso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(expiryIso.trim());
  if (!match) return 1;
  const expiryMs = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const now = new Date();
  const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const diffDays = Math.ceil((expiryMs - todayMs) / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays);
}

/**
 * Infers the base strike interval from sorted option chain rows.
 */
function inferStrikeStep(sortedRows: RawOptionRow[], fallback: number): number {
  let minGap = Number.POSITIVE_INFINITY;
  for (let i = 1; i < sortedRows.length; i++) {
    const gap = round(sortedRows[i].strike - sortedRows[i - 1].strike, 4);
    if (gap > 0 && gap < minGap) {
      minGap = gap;
    }
  }
  return Number.isFinite(minGap) ? minGap : fallback;
}

export interface ComputeSummaryOptions {
  timeYears?: number;
  riskFreeRate?: number;
  futurePrice?: number;
  shiftEvents?: ShiftEvent[];
  priceHistory?: PriceBar[];
}

/**
 * Transforms raw option rows into a fully enriched OptionChainSnapshot with AOC levels,
 * broker Greeks (with optional BS fallback only when timeYears is explicitly supplied),
 * Heat Tiers, GEX, TV/LTP breakdown, PCR/CPR, Max Pain, Sentiment Score, Reversal Prices,
 * Break-evens, and per-cell flash directions.
 */
export function computeSummaryAndFlags(
  config: SymbolConfig,
  expiry: string,
  spot: number,
  prevClose: number,
  rawRows: RawOptionRow[],
  prevSnapshot?: OptionChainSnapshot,
  options?: ComputeSummaryOptions,
): OptionChainSnapshot {
  const sortedRows = [...rawRows].sort((a, b) => a.strike - b.strike);
  const effectiveStep = inferStrikeStep(sortedRows, config.step);
  const resolvedConfig: SymbolConfig =
    effectiveStep !== config.step ? { ...config, step: effectiveStep } : config;

  const sameContext =
    prevSnapshot !== undefined &&
    prevSnapshot.symbol === config.id &&
    prevSnapshot.expiry === expiry &&
    prevSnapshot.config.instrumentKey === config.instrumentKey;

  const prevRowMap = new Map<number, OptionRow>();
  if (sameContext && prevSnapshot) {
    for (const row of prevSnapshot.rows) {
      prevRowMap.set(row.strike, row);
    }
  }

  const timeYears = options?.timeYears;
  const riskFreeRate = options?.riskFreeRate ?? 0.068;
  const hasFutureData = options?.futurePrice !== undefined;
  const futurePrice = round(options?.futurePrice ?? spot, 2);
  const futureBasis = hasFutureData ? round(futurePrice - spot, 2) : 0;
  const shiftEvents = options?.shiftEvents ?? (sameContext ? prevSnapshot?.summary.shiftEvents : undefined) ?? [];
  const priceHistory = options?.priceHistory ?? (sameContext ? prevSnapshot?.summary.priceHistory : undefined) ?? [];

  let totalCallOi = 0;
  let totalPutOi = 0;
  let totalCallChgOi = 0;
  let totalPutChgOi = 0;
  let totalCallVol = 0;
  let totalPutVol = 0;

  let atmStrike = sortedRows[0]?.strike ?? spot;
  let minStrikeDist = Number.POSITIVE_INFINITY;
  let atmCallIv = 0;
  let atmPutIv = 0;

  for (const r of sortedRows) {
    totalCallOi += r.call.oi;
    totalPutOi += r.put.oi;
    totalCallChgOi += r.call.chgOi;
    totalPutChgOi += r.put.chgOi;
    totalCallVol += r.call.volume;
    totalPutVol += r.put.volume;

    const dist = Math.abs(r.strike - spot);
    if (dist < minStrikeDist) {
      minStrikeDist = dist;
      atmStrike = r.strike;
      atmCallIv = r.call.iv;
      atmPutIv = r.put.iv;
    }
  }

  const callOiTop = buildTopTwo(sortedRows, (r) => r.call.oi);
  const putOiTop = buildTopTwo(sortedRows, (r) => r.put.oi);
  const callChgOiTop = buildTopTwo(sortedRows, (r) => Math.max(0, r.call.chgOi));
  const putChgOiTop = buildTopTwo(sortedRows, (r) => Math.max(0, r.put.chgOi));
  const callVolTop = buildTopTwo(sortedRows, (r) => r.call.volume);
  const putVolTop = buildTopTwo(sortedRows, (r) => r.put.volume);

  const resistanceStrength =
    callOiTop.firstValue > 0 ? round((callOiTop.secondValue / callOiTop.firstValue) * 100, 1) : 0;
  const supportStrength =
    putOiTop.firstValue > 0 ? round((putOiTop.secondValue / putOiTop.firstValue) * 100, 1) : 0;

  const resistance: LevelInfo = {
    strike: callOiTop.firstStrike,
    primaryValue: callOiTop.firstValue,
    secondaryStrike: callOiTop.secondStrike,
    secondaryValue: callOiTop.secondValue,
    strengthPct: resistanceStrength,
    status: classifyLevelStatus(callOiTop.firstStrike, callOiTop.secondStrike, resistanceStrength),
  };

  const support: LevelInfo = {
    strike: putOiTop.firstStrike,
    primaryValue: putOiTop.firstValue,
    secondaryStrike: putOiTop.secondStrike,
    secondaryValue: putOiTop.secondValue,
    strengthPct: supportStrength,
    status: classifyLevelStatus(putOiTop.firstStrike, putOiTop.secondStrike, supportStrength),
  };

  const maxPain = computeMaxPain(sortedRows);
  const pcrOi = round(totalPutOi / Math.max(totalCallOi, 1), 2);
  const pcrChgOi = safeSignedRatio(totalPutChgOi, totalCallChgOi);
  const pcrVol = round(totalPutVol / Math.max(totalCallVol, 1), 2);
  const cprVol = round(totalCallVol / Math.max(totalPutVol, 1), 2);
  const pcrBias = classifyPcrBias(pcrOi);
  const atmIv = round((atmCallIv + atmPutIv) / 2, 2);

  const spotChange = round(spot - prevClose, 2);
  const spotChangePct = prevClose > 0 ? round((spotChange / prevClose) * 100, 2) : 0;
  const spotDir = sameContext ? diffDir(spot, prevSnapshot?.summary.spot) : 'none';

  // Sentiment score (0 - 100): combines PCR OI, intraday ChgOI balance, spot trend, and WTT/WTB shift bias
  const pcrOiComponent = clamp(((pcrOi - 0.5) / 1.0) * 100, 0, 100);
  const chgRatio =
    (totalPutChgOi - totalCallChgOi) / Math.max(Math.abs(totalPutChgOi) + Math.abs(totalCallChgOi), 1);
  const chgOiComponent = clamp(50 + chgRatio * 50, 0, 100);
  const spotComponent = clamp(50 + spotChangePct * 18, 0, 100);

  let levelShiftAdj = 0;
  if (resistance.status === 'WTT') levelShiftAdj += 8;
  if (resistance.status === 'WTB') levelShiftAdj -= 8;
  if (support.status === 'WTT') levelShiftAdj += 6;
  if (support.status === 'WTB') levelShiftAdj -= 6;

  const sentimentScore = Math.round(
    clamp(
      pcrOiComponent * 0.42 + chgOiComponent * 0.28 + spotComponent * 0.3 + levelShiftAdj,
      0,
      100,
    ),
  );
  const sentimentLabel = classifySentimentLabel(sentimentScore);

  const nextTickCount = sameContext && prevSnapshot ? prevSnapshot.summary.tickCount + 1 : 1;

  let gexRaw = 0;

  const rows: OptionRow[] = sortedRows.map((raw) => {
    const prevRow = prevRowMap.get(raw.strike);
    const { callReversal, putReversal } = computeStrikeReversals(
      raw.strike,
      spot,
      effectiveStep,
      raw.call.ltp,
      raw.put.ltp,
      raw.call.oi,
      raw.put.oi,
      raw.call.iv,
      raw.put.iv,
    );

    const callIntrinsic = round(Math.max(0, spot - raw.strike), 2);
    const putIntrinsic = round(Math.max(0, raw.strike - spot), 2);
    const callTimeValue = round(Math.max(0, raw.call.ltp - callIntrinsic), 2);
    const putTimeValue = round(Math.max(0, raw.put.ltp - putIntrinsic), 2);

    const zeroGreeks: Greeks = { delta: 0, gamma: 0, theta: 0, vega: 0 };
    const callGreeks: Greeks = raw.call.greeks
      ? {
          delta: raw.call.greeks.delta,
          gamma: raw.call.greeks.gamma,
          theta: raw.call.greeks.theta,
          vega: raw.call.greeks.vega,
        }
      : timeYears !== undefined
        ? computeBlackScholesGreeks(
            spot,
            raw.strike,
            timeYears,
            riskFreeRate,
            raw.call.iv / 100,
            'call',
          )
        : zeroGreeks;
    const putGreeks: Greeks = raw.put.greeks
      ? {
          delta: raw.put.greeks.delta,
          gamma: raw.put.greeks.gamma,
          theta: raw.put.greeks.theta,
          vega: raw.put.greeks.vega,
        }
      : timeYears !== undefined
        ? computeBlackScholesGreeks(
            spot,
            raw.strike,
            timeYears,
            riskFreeRate,
            raw.put.iv / 100,
            'put',
          )
        : zeroGreeks;

    // Dealer Net Gamma Exposure proxy in Cr INR
    gexRaw += (raw.call.oi * callGreeks.gamma - raw.put.oi * putGreeks.gamma) * spot * spot * 0.01 / 1e7;

    const callOiDir = sameContext ? diffDir(raw.call.oi, prevRow?.call.oi) : 'none';
    const callChgOiDir = sameContext ? diffDir(raw.call.chgOi, prevRow?.call.chgOi) : 'none';
    const callVolDir = sameContext ? diffDir(raw.call.volume, prevRow?.call.volume) : 'none';
    const callLtpDir = sameContext ? diffDir(raw.call.ltp, prevRow?.call.ltp) : 'none';
    const callIvDir = sameContext ? diffDir(raw.call.iv, prevRow?.call.iv) : 'none';

    const callChanged =
      callOiDir !== 'none' ||
      callChgOiDir !== 'none' ||
      callVolDir !== 'none' ||
      callLtpDir !== 'none' ||
      callIvDir !== 'none';

    const putOiDir = sameContext ? diffDir(raw.put.oi, prevRow?.put.oi) : 'none';
    const putChgOiDir = sameContext ? diffDir(raw.put.chgOi, prevRow?.put.chgOi) : 'none';
    const putVolDir = sameContext ? diffDir(raw.put.volume, prevRow?.put.volume) : 'none';
    const putLtpDir = sameContext ? diffDir(raw.put.ltp, prevRow?.put.ltp) : 'none';
    const putIvDir = sameContext ? diffDir(raw.put.iv, prevRow?.put.iv) : 'none';

    const putChanged =
      putOiDir !== 'none' ||
      putChgOiDir !== 'none' ||
      putVolDir !== 'none' ||
      putLtpDir !== 'none' ||
      putIvDir !== 'none';

    const isHighestCallOI = raw.strike === callOiTop.firstStrike && callOiTop.firstValue > 0;
    const isSecondCallOI =
      raw.strike === callOiTop.secondStrike &&
      callOiTop.secondStrike !== callOiTop.firstStrike &&
      callOiTop.secondValue > 0;
    const isHighestPutOI = raw.strike === putOiTop.firstStrike && putOiTop.firstValue > 0;
    const isSecondPutOI =
      raw.strike === putOiTop.secondStrike &&
      putOiTop.secondStrike !== putOiTop.firstStrike &&
      putOiTop.secondValue > 0;

    const isHighestCallVol = raw.strike === callVolTop.firstStrike && callVolTop.firstValue > 0;
    const isSecondCallVol =
      raw.strike === callVolTop.secondStrike &&
      callVolTop.secondStrike !== callVolTop.firstStrike &&
      callVolTop.secondValue > 0;
    const isHighestPutVol = raw.strike === putVolTop.firstStrike && putVolTop.firstValue > 0;
    const isSecondPutVol =
      raw.strike === putVolTop.secondStrike &&
      putVolTop.secondStrike !== putVolTop.firstStrike &&
      putVolTop.secondValue > 0;

    const isSecondCallChgOI =
      raw.strike === callChgOiTop.secondStrike &&
      callChgOiTop.secondStrike !== callChgOiTop.firstStrike &&
      callChgOiTop.secondValue > 0;
    const isSecondPutChgOI =
      raw.strike === putChgOiTop.secondStrike &&
      putChgOiTop.secondStrike !== putChgOiTop.firstStrike &&
      putChgOiTop.secondValue > 0;

    const callOiPctOfMax =
      callOiTop.firstValue > 0 ? round((raw.call.oi / callOiTop.firstValue) * 100, 1) : 0;
    const putOiPctOfMax =
      putOiTop.firstValue > 0 ? round((raw.put.oi / putOiTop.firstValue) * 100, 1) : 0;

    const callChgOiPctOfMax =
      callChgOiTop.firstValue > 0 && raw.call.chgOi > 0
        ? round((raw.call.chgOi / callChgOiTop.firstValue) * 100, 1)
        : 0;
    const putChgOiPctOfMax =
      putChgOiTop.firstValue > 0 && raw.put.chgOi > 0
        ? round((raw.put.chgOi / putChgOiTop.firstValue) * 100, 1)
        : 0;

    const callVolPctOfMax =
      callVolTop.firstValue > 0 ? round((raw.call.volume / callVolTop.firstValue) * 100, 1) : 0;
    const putVolPctOfMax =
      putVolTop.firstValue > 0 ? round((raw.put.volume / putVolTop.firstValue) * 100, 1) : 0;

    const call: SideData = {
      oi: raw.call.oi,
      chgOi: raw.call.chgOi,
      volume: raw.call.volume,
      iv: round(raw.call.iv, 2),
      ltp: round(raw.call.ltp, 2),
      netChg: round(raw.call.netChg, 2),
      bidPrice: raw.call.bidPrice,
      askPrice: raw.call.askPrice,
      bidQty: raw.call.bidQty,
      askQty: raw.call.askQty,
      pop: raw.call.pop,
      instrumentKey: raw.call.instrumentKey,
      timeValue: callTimeValue,
      intrinsicValue: callIntrinsic,
      greeks: callGreeks,
      reversalPrice: callReversal,
      breakEven: round(raw.strike + raw.call.ltp, 2),
      oiStrengthPct: callOiPctOfMax,
      oiPctOfMax: callOiPctOfMax,
      chgOiPctOfMax: callChgOiPctOfMax,
      volPctOfMax: callVolPctOfMax,
      oiHeat: classifyHeatTier(raw.call.oi, callOiTop.firstValue, callOiTop.secondValue, isSecondCallOI),
      chgOiHeat: classifyHeatTier(
        raw.call.chgOi,
        callChgOiTop.firstValue,
        callChgOiTop.secondValue,
        isSecondCallChgOI,
      ),
      volHeat: classifyHeatTier(
        raw.call.volume,
        callVolTop.firstValue,
        callVolTop.secondValue,
        isSecondCallVol,
      ),
      oiDir: callOiDir,
      chgOiDir: callChgOiDir,
      volDir: callVolDir,
      ltpDir: callLtpDir,
      ivDir: callIvDir,
      tickSeq: callChanged ? (prevRow?.call.tickSeq ?? 0) + 1 : prevRow?.call.tickSeq ?? 0,
    };

    const put: SideData = {
      oi: raw.put.oi,
      chgOi: raw.put.chgOi,
      volume: raw.put.volume,
      iv: round(raw.put.iv, 2),
      ltp: round(raw.put.ltp, 2),
      netChg: round(raw.put.netChg, 2),
      bidPrice: raw.put.bidPrice,
      askPrice: raw.put.askPrice,
      bidQty: raw.put.bidQty,
      askQty: raw.put.askQty,
      pop: raw.put.pop,
      instrumentKey: raw.put.instrumentKey,
      timeValue: putTimeValue,
      intrinsicValue: putIntrinsic,
      greeks: putGreeks,
      reversalPrice: putReversal,
      breakEven: round(raw.strike - raw.put.ltp, 2),
      oiStrengthPct: putOiPctOfMax,
      oiPctOfMax: putOiPctOfMax,
      chgOiPctOfMax: putChgOiPctOfMax,
      volPctOfMax: putVolPctOfMax,
      oiHeat: classifyHeatTier(raw.put.oi, putOiTop.firstValue, putOiTop.secondValue, isSecondPutOI),
      chgOiHeat: classifyHeatTier(
        raw.put.chgOi,
        putChgOiTop.firstValue,
        putChgOiTop.secondValue,
        isSecondPutChgOI,
      ),
      volHeat: classifyHeatTier(
        raw.put.volume,
        putVolTop.firstValue,
        putVolTop.secondValue,
        isSecondPutVol,
      ),
      oiDir: putOiDir,
      chgOiDir: putChgOiDir,
      volDir: putVolDir,
      ltpDir: putLtpDir,
      ivDir: putIvDir,
      tickSeq: putChanged ? (prevRow?.put.tickSeq ?? 0) + 1 : prevRow?.put.tickSeq ?? 0,
    };

    const pcrOiRow =
      raw.call.oi > 0 ? round(clamp(raw.put.oi / raw.call.oi, 0, 99.99), 2) : raw.put.oi > 0 ? 9.99 : 0;
    const pcrChgOiRow = safeSignedRatio(raw.put.chgOi, raw.call.chgOi);

    return {
      strike: raw.strike,
      call,
      put,
      pcrOi: pcrOiRow,
      pcrChgOi: pcrChgOiRow,
      isATM: raw.strike === atmStrike,
      callIsITM: raw.strike < spot,
      putIsITM: raw.strike > spot,
      isHighestCallOI,
      isSecondCallOI,
      isHighestPutOI,
      isSecondPutOI,
      isHighestCallVol,
      isSecondCallVol,
      isHighestPutVol,
      isSecondPutVol,
    };
  });

  const atmRow = rows.find((r) => r.isATM) ?? rows[0];
  const nearSpotCallTv = atmRow ? atmRow.call.timeValue : 0;
  const nearSpotPutTv = atmRow ? atmRow.put.timeValue : 0;
  const atmCallLtp = atmRow ? atmRow.call.ltp : 0;
  const atmPutLtp = atmRow ? atmRow.put.ltp : 0;

  const tvLtpTotal = nearSpotCallTv + atmCallLtp + atmPutLtp + nearSpotPutTv;
  const tvCallPct = tvLtpTotal > 0 ? round((nearSpotCallTv / tvLtpTotal) * 100, 1) : 25;
  const ltpCallPct = tvLtpTotal > 0 ? round((atmCallLtp / tvLtpTotal) * 100, 1) : 25;
  const ltpPutPct = tvLtpTotal > 0 ? round((atmPutLtp / tvLtpTotal) * 100, 1) : 25;
  const tvPutPct =
    tvLtpTotal > 0 ? round(Math.max(0, 100 - tvCallPct - ltpCallPct - ltpPutPct), 1) : 25;

  const greeksSummary: GreeksSummaryRow[] = atmRow
    ? [
        {
          label: 'IV',
          call: atmRow.call.iv,
          put: atmRow.put.iv,
          diff: round(atmRow.call.iv - atmRow.put.iv, 2),
          decimals: 2,
          suffix: '%',
        },
        {
          label: 'Delta',
          call: atmRow.call.greeks.delta,
          put: atmRow.put.greeks.delta,
          diff: round(atmRow.call.greeks.delta + atmRow.put.greeks.delta, 4),
          decimals: 2,
        },
        {
          label: 'Vega',
          call: atmRow.call.greeks.vega,
          put: atmRow.put.greeks.vega,
          diff: round(atmRow.call.greeks.vega - atmRow.put.greeks.vega, 2),
          decimals: 2,
        },
        {
          label: 'Gamma',
          call: atmRow.call.greeks.gamma,
          put: atmRow.put.greeks.gamma,
          diff: round(atmRow.call.greeks.gamma - atmRow.put.greeks.gamma, 6),
          decimals: 5,
        },
        {
          label: 'Theta',
          call: atmRow.call.greeks.theta,
          put: atmRow.put.greeks.theta,
          diff: round(atmRow.call.greeks.theta - atmRow.put.greeks.theta, 2),
          decimals: 2,
        },
      ]
    : [];

  const summary: ChainSummary = {
    dataSource: 'upstox',
    hasFutureData,
    spot: round(spot, 2),
    prevClose: round(prevClose, 2),
    spotChange,
    spotChangePct,
    spotDir,
    futurePrice,
    futureBasis,
    pcrOi,
    pcrChgOi,
    pcrVol,
    cprVol,
    pcrBias,
    maxPain,
    atmStrike,
    atmIv,
    totalCallOi,
    totalPutOi,
    totalCallChgOi,
    totalPutChgOi,
    totalCallVol,
    totalPutVol,
    gex: round(gexRaw, 1),
    nearSpotCallTv,
    nearSpotPutTv,
    tvCallPct,
    ltpCallPct,
    ltpPutPct,
    tvPutPct,
    greeksSummary,
    shiftEvents,
    priceHistory,
    support,
    resistance,
    sentimentScore,
    sentimentLabel,
    updatedAt: Date.now(),
    tickCount: nextTickCount,
  };

  return {
    symbol: resolvedConfig.id,
    expiry,
    config: resolvedConfig,
    summary,
    rows,
  };
}

/**
 * Manual AOC Reversal Calculator — computes Extension of Support (EOS),
 * Extension of Resistance (EOR), break-evens, reversal zone, dominance, and explanation.
 */
export function calculateManualReversal(input: ManualReversalInput): ManualReversalResult {
  const spot = Math.max(0, input.spot);
  const strike = Math.max(0, input.strike);
  const step = Math.max(1, input.step);
  const callLtp = Math.max(0, input.callLtp);
  const putLtp = Math.max(0, input.putLtp);
  const callOi = Math.max(0, input.callOi);
  const putOi = Math.max(0, input.putOi);
  const iv = Math.max(0.5, input.iv);
  const dte = clamp(input.dte ?? 4, 0.25, 365);

  const { callReversal, putReversal } = computeStrikeReversals(
    strike,
    spot,
    step,
    callLtp,
    putLtp,
    callOi,
    putOi,
    iv,
    iv,
  );

  const callBreakEven = round(strike + callLtp, 2);
  const putBreakEven = round(strike - putLtp, 2);

  const totalOi = callOi + putOi;
  const pcrAtStrike = callOi > 0 ? round(putOi / callOi, 2) : putOi > 0 ? 9.99 : 1;
  const imbalance = totalOi > 0 ? (putOi - callOi) / totalOi : 0;

  let dominantSide: ManualReversalResult['dominantSide'] = 'Balanced';
  if (imbalance >= 0.1) dominantSide = 'Put Writers (Support)';
  else if (imbalance <= -0.1) dominantSide = 'Call Writers (Resistance)';

  const strengthPct = totalOi > 0 ? round((Math.max(callOi, putOi) / totalOi) * 100, 1) : 50;

  // Expected 1-sigma implied move based on straddle premium blended with IV*sqrt(T)
  const straddle = callLtp + putLtp;
  const ivMove = spot * (iv / 100) * Math.sqrt(dte / 365);
  const impliedMove = round(straddle > 0 ? straddle * 0.65 + ivMove * 0.35 : ivMove, 2);

  const low = round(Math.min(putReversal, callReversal), 2);
  const high = round(Math.max(putReversal, callReversal), 2);
  const midpoint = round((low + high) / 2, 2);

  const dominantText =
    dominantSide === 'Balanced'
      ? `OI is balanced (${strengthPct}% max share, PCR ${pcrAtStrike.toFixed(2)}), suggesting two-way mean reversion around ${formatNumber(strike, 0)}.`
      : `${dominantSide} dominate at ${strengthPct}% of strike OI (PCR ${pcrAtStrike.toFixed(2)}), shifting expected defense pressure toward ${dominantSide === 'Put Writers (Support)' ? 'upside protection' : 'overhead supply'}.`;

  const explanation: string[] = [
    `Extension of Support (EOS) at ${formatINR(putReversal)} sits inside the Put Break-even (${formatINR(putBreakEven)}) where Put writer hedging typically stabilizes dips.`,
    `Extension of Resistance (EOR) at ${formatINR(callReversal)} sits inside the Call Break-even (${formatINR(callBreakEven)}) where Call writer defense typically caps rallies.`,
    `Reversal zone spans ${formatNumber(low, 2)} – ${formatNumber(high, 2)} (midpoint ${formatNumber(midpoint, 2)}), with a ±${formatNumber(impliedMove, 2)} implied range over ${dte} DTE at ${iv.toFixed(1)}% IV.`,
    dominantText,
  ];

  return {
    eos: putReversal,
    eor: callReversal,
    callBreakEven,
    putBreakEven,
    reversalZone: { low, high, midpoint },
    dominantSide,
    strengthPct,
    pcrAtStrike,
    impliedMove,
    explanation,
  };
}
