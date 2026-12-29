import type {
  MarketFeedProvider,
  OptionChainSnapshot,
  PriceBar,
  RawOptionRow,
  ShiftEvent,
  SnapshotListener,
  SymbolConfig,
  SymbolId,
} from '../types/market';
import { computeSummaryAndFlags, normalCdf } from '../utils/aocMath';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatExpiryDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = MONTHS[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
}

function formatClockTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function roundToTick(value: number): number {
  return Math.round(value * 20) / 20;
}

/**
 * Generates upcoming weekly expiry dates for the requested weekday (0=Sun ... 6=Sat).
 */
function generateWeeklyExpiries(targetWeekday: number, count = 4): string[] {
  const dates: string[] = [];
  const cursor = new Date();
  cursor.setHours(15, 30, 0, 0);

  const dayDiff = (targetWeekday - cursor.getDay() + 7) % 7;
  cursor.setDate(cursor.getDate() + (dayDiff === 0 ? 7 : dayDiff));

  for (let i = 0; i < count; i++) {
    dates.push(formatExpiryDate(cursor));
    cursor.setDate(cursor.getDate() + 7);
  }
  return dates;
}

/**
 * Generates upcoming monthly expiry dates (around the 19th of upcoming months).
 */
function generateMonthlyExpiries(targetDay = 19, count = 4): string[] {
  const dates: string[] = [];
  const now = new Date();
  let monthOffset = now.getDate() >= targetDay - 1 ? 1 : 0;

  while (dates.length < count) {
    const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, targetDay, 23, 30, 0, 0);
    // Avoid weekends
    if (d.getDay() === 0) d.setDate(d.getDate() - 2);
    if (d.getDay() === 6) d.setDate(d.getDate() - 1);
    dates.push(formatExpiryDate(d));
    monthOffset++;
  }
  return dates;
}

export const SYMBOLS: Record<SymbolId, SymbolConfig> = {
  NIFTY: {
    id: 'NIFTY',
    label: 'NIFTY 50',
    exchange: 'NSE',
    step: 50,
    lotSize: 75,
    baseSpot: 24250,
    baseIv: 13.8,
    strikesEachSide: 20,
    expiries: generateWeeklyExpiries(4, 4), // Thursday
  },
  BANKNIFTY: {
    id: 'BANKNIFTY',
    label: 'BANK NIFTY',
    exchange: 'NSE',
    step: 100,
    lotSize: 30,
    baseSpot: 51850,
    baseIv: 16.4,
    strikesEachSide: 20,
    expiries: generateWeeklyExpiries(3, 4), // Wednesday
  },
  FINNIFTY: {
    id: 'FINNIFTY',
    label: 'FIN NIFTY',
    exchange: 'NSE',
    step: 50,
    lotSize: 65,
    baseSpot: 23650,
    baseIv: 14.6,
    strikesEachSide: 20,
    expiries: generateWeeklyExpiries(2, 4), // Tuesday
  },
  MIDCPNIFTY: {
    id: 'MIDCPNIFTY',
    label: 'MIDCP NIFTY',
    exchange: 'NSE',
    step: 25,
    lotSize: 120,
    baseSpot: 12650,
    baseIv: 16.2,
    strikesEachSide: 20,
    expiries: generateWeeklyExpiries(1, 4), // Monday
  },
  SENSEX: {
    id: 'SENSEX',
    label: 'SENSEX',
    exchange: 'BSE',
    step: 100,
    lotSize: 20,
    baseSpot: 79900,
    baseIv: 13.2,
    strikesEachSide: 20,
    expiries: generateWeeklyExpiries(5, 4), // Friday
  },
  BANKEX: {
    id: 'BANKEX',
    label: 'BANKEX',
    exchange: 'BSE',
    step: 100,
    lotSize: 30,
    baseSpot: 59150,
    baseIv: 15.6,
    strikesEachSide: 20,
    expiries: generateWeeklyExpiries(1, 4), // Monday
  },
  CRUDEOIL: {
    id: 'CRUDEOIL',
    label: 'CRUDE OIL',
    exchange: 'MCX',
    step: 50,
    lotSize: 100,
    baseSpot: 5920,
    baseIv: 31.5,
    strikesEachSide: 20,
    expiries: generateMonthlyExpiries(19, 4),
  },
};

export const SYMBOL_LIST: SymbolConfig[] = Object.values(SYMBOLS);

/**
 * Deterministic mulberry32 PRNG for reproducible initial chains per symbol/expiry.
 */
function createSeededRandom(seedStr: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function blackScholesPrice(
  spot: number,
  strike: number,
  timeYears: number,
  rate: number,
  vol: number,
  type: 'call' | 'put',
): number {
  const safeVol = Math.max(0.05, vol);
  const safeT = Math.max(1 / 3650, timeYears);
  const sqrtT = Math.sqrt(safeT);
  const d1 = (Math.log(spot / strike) + (rate + 0.5 * safeVol * safeVol) * safeT) / (safeVol * sqrtT);
  const d2 = d1 - safeVol * sqrtT;

  const raw =
    type === 'call'
      ? spot * normalCdf(d1) - strike * Math.exp(-rate * safeT) * normalCdf(d2)
      : strike * Math.exp(-rate * safeT) * normalCdf(-d2) - spot * normalCdf(-d1);

  return Math.max(0.05, roundToTick(raw));
}

function getDteYears(config: SymbolConfig, expiry: string): number {
  const idx = Math.max(0, config.expiries.indexOf(expiry));
  const baseDays = config.exchange === 'MCX' ? 18 : 4;
  const stepDays = config.exchange === 'MCX' ? 30 : 7;
  return (baseDays + idx * stepDays) / 365;
}

function computeSmileIv(baseIv: number, spot: number, strike: number, step: number, jitter = 0): number {
  const moneyness = (strike - spot) / (step * 12);
  // Subtle downside skew (puts trade richer than calls) + smile curvature
  const skew = -moneyness * 2.1;
  const curvature = moneyness * moneyness * 4.2;
  return Math.max(6.5, Math.round((baseIv + skew + curvature + jitter) * 100) / 100);
}

function roundBoost(strike: number, step: number): number {
  const majorUnit = step * 10; // e.g., 500 for NIFTY, 1000 for BANKNIFTY/SENSEX
  const halfUnit = step * 5;
  if (strike % majorUnit === 0) return 1.85;
  if (strike % halfUnit === 0) return 1.38;
  if (strike % (step * 2) === 0) return 1.08;
  return 0.88;
}

function oiScaleForSymbol(symbol: SymbolId): number {
  switch (symbol) {
    case 'NIFTY':
      return 3800000;
    case 'BANKNIFTY':
      return 1950000;
    case 'FINNIFTY':
      return 920000;
    case 'MIDCPNIFTY':
      return 1150000;
    case 'SENSEX':
      return 1350000;
    case 'BANKEX':
      return 680000;
    case 'CRUDEOIL':
      return 12500;
  }
}

function getBasisBounds(config: SymbolConfig): { min: number; max: number } {
  switch (config.id) {
    case 'NIFTY':
      return { min: -23, max: 65 };
    case 'FINNIFTY':
      return { min: -20, max: 58 };
    case 'MIDCPNIFTY':
      return { min: -18, max: 42 };
    case 'BANKNIFTY':
      return { min: -42, max: 125 };
    case 'SENSEX':
      return { min: -60, max: 180 };
    case 'BANKEX':
      return { min: -45, max: 145 };
    case 'CRUDEOIL':
      return { min: -18, max: 35 };
  }
}

function buildInitialPriceHistory(
  config: SymbolConfig,
  prevClose: number,
  currentSpot: number,
  rng: () => number,
  barCount = 42,
): PriceBar[] {
  const bars: PriceBar[] = [];
  const startMinutes = 9 * 60 + 15; // 09:15 IST session open
  const rawCloses: number[] = [];

  let cursor = prevClose + (rng() - 0.45) * config.step * 0.65;
  for (let i = 0; i < barCount; i++) {
    const progress = i / (barCount - 1);
    const wave = Math.sin(progress * Math.PI * 2.8 + rng() * 0.4) * config.step * 0.22;
    const pull = (currentSpot - cursor) * (0.06 + progress * 0.14);
    const noise = (rng() - 0.5) * config.step * 0.55;
    cursor = cursor + pull + wave * 0.25 + noise;
    rawCloses.push(cursor);
  }
  // Anchor final close cleanly to currentSpot
  rawCloses[barCount - 1] = currentSpot;

  let prevBarClose = roundToTick(prevClose + (rng() - 0.5) * config.step * 0.3);
  for (let i = 0; i < barCount; i++) {
    const totalMins = startMinutes + i * 5;
    const hh = String(Math.floor(totalMins / 60) % 24).padStart(2, '0');
    const mm = String(totalMins % 60).padStart(2, '0');
    const open = prevBarClose;
    const close = roundToTick(rawCloses[i]);
    const wickScale = config.step * (0.08 + rng() * 0.28);
    const high = roundToTick(Math.max(open, close) + wickScale * (0.5 + rng() * 0.7));
    const low = roundToTick(Math.min(open, close) - wickScale * (0.5 + rng() * 0.7));
    const baseVol = Math.max(100, Math.round(oiScaleForSymbol(config.id) * 0.018));
    const uShape = 1.45 - Math.sin((i / barCount) * Math.PI) * 0.55;
    const volume = Math.round(baseVol * uShape * (0.65 + rng() * 0.85));

    bars.push({
      time: `${hh}:${mm}`,
      open,
      high,
      low,
      close,
      volume,
    });
    prevBarClose = close;
  }

  return bars;
}

function buildInitialShiftEvents(
  config: SymbolConfig,
  supportStrike: number,
  resistanceStrike: number,
  rng: () => number,
): ShiftEvent[] {
  const sfbSupport = rng() > 0.45;
  const sfbResist = rng() > 0.5;
  const supportPrev = sfbSupport ? supportStrike - config.step : supportStrike + config.step;
  const resistPrev = sfbResist ? resistanceStrike - config.step : resistanceStrike + config.step;
  const supportEarlier = sfbSupport ? supportPrev - config.step : supportPrev + config.step;

  return [
    {
      side: 'R',
      tag: sfbResist ? 'SFB' : 'SFT',
      fromStrike: resistPrev,
      toStrike: resistanceStrike,
      time: '11:42',
    },
    {
      side: 'S',
      tag: sfbSupport ? 'SFB' : 'SFT',
      fromStrike: supportPrev,
      toStrike: supportStrike,
      time: '10:55',
    },
    {
      side: 'S',
      tag: sfbSupport ? 'SFB' : 'SFT',
      fromStrike: supportEarlier,
      toStrike: supportPrev,
      time: '09:44',
    },
  ];
}

interface ChainState {
  config: SymbolConfig;
  expiry: string;
  spot: number;
  prevClose: number;
  futureBasis: number;
  rows: RawOptionRow[];
  openCallLtp: number[];
  openPutLtp: number[];
  shiftEvents: ShiftEvent[];
  priceHistory: PriceBar[];
  ticksInCurrentBar: number;
  snapshot: OptionChainSnapshot;
}

function buildInitialState(config: SymbolConfig, expiry: string): ChainState {
  const rng = createSeededRandom(`${config.id}:${expiry}`);
  const atmBase = Math.round(config.baseSpot / config.step) * config.step;
  const initialDrift = (rng() - 0.44) * config.step * 1.4;
  const spot = roundToTick(config.baseSpot + initialDrift);
  const prevClose = roundToTick(config.baseSpot - (rng() - 0.48) * config.step * 1.9);
  const expiryIdx = Math.max(0, config.expiries.indexOf(expiry));
  const timeYears = getDteYears(config, expiry);
  const riskFreeRate = config.exchange === 'MCX' ? 0.065 : 0.068;

  const bounds = getBasisBounds(config);
  const futureBasis = roundToTick(bounds.min + rng() * (bounds.max - bounds.min));
  const futurePrice = roundToTick(spot + futureBasis);

  const baseScale = oiScaleForSymbol(config.id) * Math.max(0.32, 1 - expiryIdx * 0.22);
  const callWallOffset = config.step * (3 + Math.floor(rng() * 3));
  const putWallOffset = config.step * (2 + Math.floor(rng() * 3));
  const callWallStrike = atmBase + callWallOffset;
  const putWallStrike = atmBase - putWallOffset;

  const rows: RawOptionRow[] = [];
  const openCallLtp: number[] = [];
  const openPutLtp: number[] = [];

  for (let i = -config.strikesEachSide; i <= config.strikesEachSide; i++) {
    const strike = atmBase + i * config.step;
    const distFromSpot = (strike - spot) / config.step;
    const distCallWall = (strike - callWallStrike) / (config.step * 4.2);
    const distPutWall = (strike - putWallStrike) / (config.step * 4.2);

    const callIv = computeSmileIv(config.baseIv, spot, strike, config.step, (rng() - 0.5) * 0.8);
    const putIv = computeSmileIv(
      config.baseIv + 0.35,
      spot,
      strike,
      config.step,
      (rng() - 0.5) * 0.8,
    );

    const callLtp = blackScholesPrice(spot, strike, timeYears, riskFreeRate, callIv / 100, 'call');
    const putLtp = blackScholesPrice(spot, strike, timeYears, riskFreeRate, putIv / 100, 'put');

    const prevCallLtp = blackScholesPrice(
      prevClose,
      strike,
      timeYears + 1 / 365,
      riskFreeRate,
      (callIv + (rng() - 0.5) * 0.6) / 100,
      'call',
    );
    const prevPutLtp = blackScholesPrice(
      prevClose,
      strike,
      timeYears + 1 / 365,
      riskFreeRate,
      (putIv + (rng() - 0.5) * 0.6) / 100,
      'put',
    );

    const boost = roundBoost(strike, config.step);
    const callDistWeight = Math.exp(-0.5 * distCallWall * distCallWall);
    const atmWeight = Math.exp(-0.5 * Math.pow(distFromSpot / 5.2, 2));
    const putDistWeight = Math.exp(-0.5 * distPutWall * distPutWall);

    const callOiRaw =
      baseScale * (0.68 * callDistWeight + 0.34 * atmWeight + 0.06) * boost * (0.82 + rng() * 0.36);
    const putOiRaw =
      baseScale * (0.72 * putDistWeight + 0.36 * atmWeight + 0.06) * boost * (0.82 + rng() * 0.36);

    const lotRound = config.exchange === 'MCX' ? 1 : config.lotSize;
    const callOi = Math.max(lotRound * 2, Math.round(callOiRaw / lotRound) * lotRound);
    const putOi = Math.max(lotRound * 2, Math.round(putOiRaw / lotRound) * lotRound);

    const callChgFrac = (rng() - 0.24) * 0.34;
    const putChgFrac = (rng() - 0.22) * 0.36;
    const callChgOi = Math.round((callOi * callChgFrac) / lotRound) * lotRound;
    const putChgOi = Math.round((putOi * putChgFrac) / lotRound) * lotRound;

    const volMultiplier = 1.6 + atmWeight * 5.8 + rng() * 2.4;
    const callVolume = Math.max(
      lotRound,
      Math.round((callOi * volMultiplier * 0.22) / lotRound) * lotRound,
    );
    const putVolume = Math.max(
      lotRound,
      Math.round((putOi * volMultiplier * 0.23) / lotRound) * lotRound,
    );

    rows.push({
      strike,
      call: {
        oi: callOi,
        chgOi: callChgOi,
        volume: callVolume,
        iv: callIv,
        ltp: callLtp,
        netChg: roundToTick(callLtp - prevCallLtp),
      },
      put: {
        oi: putOi,
        chgOi: putChgOi,
        volume: putVolume,
        iv: putIv,
        ltp: putLtp,
        netChg: roundToTick(putLtp - prevPutLtp),
      },
    });
    openCallLtp.push(prevCallLtp);
    openPutLtp.push(prevPutLtp);
  }

  const priceHistory = buildInitialPriceHistory(config, prevClose, spot, rng, 42);
  const seedSnapshot = computeSummaryAndFlags(
    config,
    expiry,
    spot,
    prevClose,
    rows,
    undefined,
    {
      timeYears,
      riskFreeRate,
      futurePrice,
      shiftEvents: [],
      priceHistory,
    },
  );

  const shiftEvents = buildInitialShiftEvents(
    config,
    seedSnapshot.summary.support.strike,
    seedSnapshot.summary.resistance.strike,
    rng,
  );

  const snapshot: OptionChainSnapshot = {
    ...seedSnapshot,
    summary: {
      ...seedSnapshot.summary,
      shiftEvents,
    },
  };

  return {
    config,
    expiry,
    spot,
    prevClose,
    futureBasis,
    rows,
    openCallLtp,
    openPutLtp,
    shiftEvents,
    priceHistory,
    ticksInCurrentBar: 0,
    snapshot,
  };
}

function advanceState(state: ChainState): ChainState {
  const { config, expiry } = state;
  const volStep = config.step * 0.085;
  const meanRevert = (config.baseSpot - state.spot) * 0.015;
  const spotDelta = (Math.random() - 0.495) * volStep * 2 + meanRevert;
  const nextSpot = roundToTick(state.spot + spotDelta);

  const bounds = getBasisBounds(config);
  const basisDrift = (Math.random() - 0.5) * config.step * 0.04;
  const nextBasis = Math.min(bounds.max, Math.max(bounds.min, roundToTick(state.futureBasis + basisDrift)));
  const futurePrice = roundToTick(nextSpot + nextBasis);

  const timeYears = getDteYears(config, expiry);
  const riskFreeRate = config.exchange === 'MCX' ? 0.065 : 0.068;
  const lotRound = config.exchange === 'MCX' ? 1 : config.lotSize;
  const globalIvShift = (Math.random() - 0.5) * 0.14;

  const nextRows: RawOptionRow[] = state.rows.map((row, idx) => {
    const distFromAtm = Math.abs(row.strike - nextSpot) / config.step;
    const isActiveBand = distFromAtm <= 8;
    const updateChance = isActiveBand ? 0.72 : 0.34;
    const shouldPulse = Math.random() < updateChance;

    const callIvJitter = shouldPulse ? globalIvShift + (Math.random() - 0.5) * 0.18 : 0;
    const putIvJitter = shouldPulse ? globalIvShift + (Math.random() - 0.5) * 0.18 : 0;

    const callIv = Math.max(6.0, Math.round((row.call.iv + callIvJitter) * 100) / 100);
    const putIv = Math.max(6.0, Math.round((row.put.iv + putIvJitter) * 100) / 100);

    const callLtp = blackScholesPrice(
      nextSpot,
      row.strike,
      timeYears,
      riskFreeRate,
      callIv / 100,
      'call',
    );
    const putLtp = blackScholesPrice(
      nextSpot,
      row.strike,
      timeYears,
      riskFreeRate,
      putIv / 100,
      'put',
    );

    const callTickBias = distFromAtm <= 5 ? 0.018 : 0.008;
    const callOiDeltaLots = shouldPulse
      ? Math.round((Math.random() - 0.45) * Math.max(2, row.call.oi / lotRound) * callTickBias)
      : 0;
    const putOiDeltaLots = shouldPulse
      ? Math.round((Math.random() - 0.45) * Math.max(2, row.put.oi / lotRound) * callTickBias)
      : 0;

    const callOiDelta = callOiDeltaLots * lotRound;
    const putOiDelta = putOiDeltaLots * lotRound;

    const callOi = Math.max(lotRound, row.call.oi + callOiDelta);
    const putOi = Math.max(lotRound, row.put.oi + putOiDelta);

    const callChgOi = row.call.chgOi + (callOi - row.call.oi);
    const putChgOi = row.put.chgOi + (putOi - row.put.oi);

    const callVolAdd = shouldPulse
      ? Math.max(1, Math.round(Math.random() * (isActiveBand ? 45 : 14) + 2)) * lotRound
      : 0;
    const putVolAdd = shouldPulse
      ? Math.max(1, Math.round(Math.random() * (isActiveBand ? 45 : 14) + 2)) * lotRound
      : 0;

    return {
      strike: row.strike,
      call: {
        oi: callOi,
        chgOi: callChgOi,
        volume: row.call.volume + callVolAdd,
        iv: callIv,
        ltp: callLtp,
        netChg: roundToTick(callLtp - state.openCallLtp[idx]),
      },
      put: {
        oi: putOi,
        chgOi: putChgOi,
        volume: row.put.volume + putVolAdd,
        iv: putIv,
        ltp: putLtp,
        netChg: roundToTick(putLtp - state.openPutLtp[idx]),
      },
    };
  });

  // Update intraday OHLCV bar series
  const nextHistory = [...state.priceHistory];
  let nextTicksInBar = state.ticksInCurrentBar + 1;
  const volIncrement = Math.round(Math.max(50, oiScaleForSymbol(config.id) * 0.0025 * (0.5 + Math.random())));
  const lastBar = nextHistory[nextHistory.length - 1];

  if (nextTicksInBar >= 8 || !lastBar) {
    const newBar: PriceBar = {
      time: formatClockTime(new Date()),
      open: lastBar ? lastBar.close : nextSpot,
      high: Math.max(lastBar ? lastBar.close : nextSpot, nextSpot),
      low: Math.min(lastBar ? lastBar.close : nextSpot, nextSpot),
      close: nextSpot,
      volume: volIncrement,
    };
    nextHistory.push(newBar);
    if (nextHistory.length > 48) {
      nextHistory.shift();
    }
    nextTicksInBar = 0;
  } else {
    nextHistory[nextHistory.length - 1] = {
      ...lastBar,
      high: Math.max(lastBar.high, nextSpot),
      low: Math.min(lastBar.low, nextSpot),
      close: nextSpot,
      volume: lastBar.volume + volIncrement,
    };
  }

  let nextSnapshot = computeSummaryAndFlags(
    config,
    expiry,
    nextSpot,
    state.prevClose,
    nextRows,
    state.snapshot,
    {
      timeYears,
      riskFreeRate,
      futurePrice,
      shiftEvents: state.shiftEvents,
      priceHistory: nextHistory,
    },
  );

  // Detect live Support / Resistance shifts and append SFB / SFT events
  const prevSupport = state.snapshot.summary.support.strike;
  const nextSupport = nextSnapshot.summary.support.strike;
  const prevResistance = state.snapshot.summary.resistance.strike;
  const nextResistance = nextSnapshot.summary.resistance.strike;
  let nextShiftEvents = state.shiftEvents;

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
    nextShiftEvents = [...added, ...state.shiftEvents].slice(0, 12);
    nextSnapshot = {
      ...nextSnapshot,
      summary: {
        ...nextSnapshot.summary,
        shiftEvents: nextShiftEvents,
      },
    };
  }

  return {
    ...state,
    spot: nextSpot,
    futureBasis: nextBasis,
    rows: nextRows,
    shiftEvents: nextShiftEvents,
    priceHistory: nextHistory,
    ticksInCurrentBar: nextTicksInBar,
    snapshot: nextSnapshot,
  };
}

export class SimulatedMarketFeed implements MarketFeedProvider {
  private states = new Map<string, ChainState>();
  private listeners = new Set<SnapshotListener>();
  private timerId: ReturnType<typeof setInterval> | null = null;
  private paused = false;
  private activeSymbol: SymbolId;
  private activeExpiry: string;
  private readonly intervalMs: number;

  constructor(
    initialSymbol: SymbolId = 'NIFTY',
    intervalMs = 2500,
    autoStart = true,
  ) {
    this.activeSymbol = initialSymbol;
    this.activeExpiry = SYMBOLS[initialSymbol].expiries[0];
    this.intervalMs = intervalMs;
    this.ensureState(this.activeSymbol, this.activeExpiry);

    if (autoStart) {
      this.startTimer();
    }
  }

  private key(symbol: SymbolId, expiry: string): string {
    return `${symbol}::${expiry}`;
  }

  private ensureState(symbol: SymbolId, expiry?: string): ChainState {
    const config = SYMBOLS[symbol];
    const resolvedExpiry =
      expiry && config.expiries.includes(expiry) ? expiry : config.expiries[0];
    const k = this.key(symbol, resolvedExpiry);
    let state = this.states.get(k);
    if (!state) {
      state = buildInitialState(config, resolvedExpiry);
      this.states.set(k, state);
    }
    return state;
  }

  private startTimer(): void {
    if (this.timerId !== null) return;
    this.timerId = setInterval(() => {
      if (!this.paused && this.listeners.size > 0) {
        this.triggerTick();
      }
    }, this.intervalMs);
  }

  private stopTimer(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private emit(snapshot: OptionChainSnapshot): void {
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  getSnapshot(symbol?: SymbolId, expiry?: string): OptionChainSnapshot {
    const targetSymbol = symbol ?? this.activeSymbol;
    const config = SYMBOLS[targetSymbol];
    const targetExpiry =
      expiry && config.expiries.includes(expiry)
        ? expiry
        : targetSymbol === this.activeSymbol
          ? this.activeExpiry
          : config.expiries[0];

    this.activeSymbol = targetSymbol;
    this.activeExpiry = targetExpiry;
    return this.ensureState(targetSymbol, targetExpiry).snapshot;
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    if (this.timerId === null) {
      this.startTimer();
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  isPaused(): boolean {
    return this.paused;
  }

  triggerTick(): void {
    const k = this.key(this.activeSymbol, this.activeExpiry);
    const current = this.ensureState(this.activeSymbol, this.activeExpiry);
    const next = advanceState(current);
    this.states.set(k, next);
    this.emit(next.snapshot);
  }

  disconnect(): void {
    this.stopTimer();
    this.listeners.clear();
  }
}

export function createSimulatedMarketFeed(
  initialSymbol: SymbolId = 'NIFTY',
  intervalMs = 2500,
): MarketFeedProvider {
  return new SimulatedMarketFeed(initialSymbol, intervalMs);
}

export const marketFeed: MarketFeedProvider = new SimulatedMarketFeed('NIFTY', 2500);
