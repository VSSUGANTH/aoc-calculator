import { useEffect, useMemo, useState } from 'react';
import { Calculator, Info, RotateCcw, X, Zap } from 'lucide-react';
import type { OptionChainSnapshot } from '../types/market';
import {
  calculateManualReversal,
  computeDteFromExpiry,
  formatCompactOI,
  formatINR,
  formatNumber,
} from '../utils/aocMath';

export interface CalcSeed {
  spot: number;
  strike: number;
  step: number;
  callLtp: number;
  putLtp: number;
  callOi: number;
  putOi: number;
  callChgOi: number;
  putChgOi: number;
  callVolume: number;
  putVolume: number;
  iv: number;
  dte: number;
}

interface ReversalCalculatorModalProps {
  isOpen: boolean;
  snapshot: OptionChainSnapshot | null;
  selectedStrike: number | null;
  seed: CalcSeed | null;
  onClose: () => void;
}

interface FormState {
  step: string;
  spot: string;
  strike: string;
  dte: string;
  iv: string;
  callLtp: string;
  callOi: string;
  callChgOi: string;
  callVolume: string;
  putLtp: string;
  putOi: string;
  putChgOi: string;
  putVolume: string;
}

function buildSeedFromSnapshot(
  snapshot: OptionChainSnapshot,
  strike: number | null,
): CalcSeed {
  const targetRow =
    (strike !== null ? snapshot.rows.find((r) => r.strike === strike) : undefined) ??
    snapshot.rows.find((r) => r.isATM) ??
    snapshot.rows[0];
  const defaultDte = computeDteFromExpiry(snapshot.expiry);

  return {
    spot: snapshot.summary.spot,
    strike: targetRow.strike,
    step: snapshot.config.step,
    callLtp: targetRow.call.ltp,
    putLtp: targetRow.put.ltp,
    callOi: targetRow.call.oi,
    putOi: targetRow.put.oi,
    callChgOi: targetRow.call.chgOi,
    putChgOi: targetRow.put.chgOi,
    callVolume: targetRow.call.volume,
    putVolume: targetRow.put.volume,
    iv: Math.round(((targetRow.call.iv + targetRow.put.iv) / 2) * 100) / 100,
    dte: defaultDte,
  };
}

function seedToForm(s: CalcSeed): FormState {
  return {
    step: String(s.step),
    spot: String(s.spot),
    strike: String(s.strike),
    dte: String(s.dte),
    iv: String(s.iv),
    callLtp: String(s.callLtp),
    callOi: String(s.callOi),
    callChgOi: String(s.callChgOi),
    callVolume: String(s.callVolume),
    putLtp: String(s.putLtp),
    putOi: String(s.putOi),
    putChgOi: String(s.putChgOi),
    putVolume: String(s.putVolume),
  };
}

const EMPTY_FORM: FormState = {
  step: '50',
  spot: '',
  strike: '',
  dte: '4',
  iv: '14',
  callLtp: '',
  callOi: '',
  callChgOi: '0',
  callVolume: '0',
  putLtp: '',
  putOi: '',
  putChgOi: '0',
  putVolume: '0',
};

function parseNum(raw: string, fallback = 0): number {
  const cleaned = raw.trim().replace(/,/g, '');
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return fallback;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

const INPUT_CLASS =
  'font-num w-full rounded-lg border border-aoc-border bg-aoc-bg px-2.5 py-1.5 text-xs font-medium text-aoc-text outline-none transition placeholder:text-aoc-muted/70 focus:border-aoc-gold focus:ring-1 focus:ring-aoc-gold/40';

const LABEL_CLASS =
  'mb-1 block text-[10px] font-semibold uppercase tracking-wider text-aoc-muted';

export function ReversalCalculatorModal({
  isOpen,
  snapshot,
  selectedStrike,
  seed,
  onClose,
}: ReversalCalculatorModalProps) {
  const [form, setForm] = useState<FormState>(() => {
    if (seed) return seedToForm(seed);
    if (snapshot) return seedToForm(buildSeedFromSnapshot(snapshot, selectedStrike));
    return EMPTY_FORM;
  });

  // Sync form whenever modal opens with a new seed
  useEffect(() => {
    if (isOpen) {
      if (seed) {
        setForm(seedToForm(seed));
      } else if (snapshot) {
        setForm(seedToForm(buildSeedFromSnapshot(snapshot, null)));
      } else {
        setForm(EMPTY_FORM);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, seed]);

  const updateField = (key: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleLoadAtm = () => {
    if (!snapshot) return;
    setForm(seedToForm(buildSeedFromSnapshot(snapshot, snapshot.summary.atmStrike)));
  };

  const handleLoadSelected = () => {
    if (snapshot && selectedStrike !== null) {
      setForm(seedToForm(buildSeedFromSnapshot(snapshot, selectedStrike)));
    }
  };

  const handleReset = () => {
    setForm(EMPTY_FORM);
  };

  const calculation = useMemo(() => {
    const spot = parseNum(form.spot, NaN);
    const strike = parseNum(form.strike, NaN);
    const step = parseNum(form.step, NaN);

    if (
      !Number.isFinite(spot) ||
      spot <= 0 ||
      !Number.isFinite(strike) ||
      strike <= 0 ||
      !Number.isFinite(step) ||
      step <= 0
    ) {
      return { valid: false as const, result: null, flow: null };
    }

    const callLtp = Math.max(0, parseNum(form.callLtp, 0));
    const putLtp = Math.max(0, parseNum(form.putLtp, 0));
    const callOi = Math.max(0, parseNum(form.callOi, 0));
    const putOi = Math.max(0, parseNum(form.putOi, 0));
    const callChgOi = parseNum(form.callChgOi, 0);
    const putChgOi = parseNum(form.putChgOi, 0);
    const callVolume = Math.max(0, parseNum(form.callVolume, 0));
    const putVolume = Math.max(0, parseNum(form.putVolume, 0));
    const iv = Math.max(0.5, parseNum(form.iv, 14));
    const dte = Math.max(0.25, parseNum(form.dte, 4));

    const result = calculateManualReversal({
      spot,
      strike,
      step,
      callLtp,
      putLtp,
      callOi,
      putOi,
      iv,
      dte,
    });

    const netChgFlow = putChgOi - callChgOi;
    const absChgSum = Math.abs(callChgOi) + Math.abs(putChgOi);
    const chgBiasRatio = absChgSum > 0 ? netChgFlow / absChgSum : 0;
    const volRatio = callVolume > 0 ? putVolume / callVolume : putVolume > 0 ? 9.99 : 1;
    const totalVol = Math.max(callVolume + putVolume, 1);
    const callVolShare = (callVolume / totalVol) * 100;
    const putVolShare = (putVolume / totalVol) * 100;

    let flowLabel: 'Put Writing (Bullish)' | 'Call Writing (Bearish)' | 'Neutral / Two-way' =
      'Neutral / Two-way';
    if (chgBiasRatio >= 0.14) flowLabel = 'Put Writing (Bullish)';
    else if (chgBiasRatio <= -0.14) flowLabel = 'Call Writing (Bearish)';

    return {
      valid: true as const,
      result,
      flow: {
        netChgFlow,
        chgBiasPct: Math.round(50 + chgBiasRatio * 50),
        flowLabel,
        volRatio,
        callVolShare,
        putVolShare,
        hasVolume: callVolume + putVolume > 0,
      },
    };
  }, [form]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Manual AOC Reversal Calculator"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal Container */}
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-aoc-border bg-aoc-surface shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-aoc-border bg-aoc-surface2/80 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-aoc-gold/45 bg-aoc-gold/15 text-aoc-gold">
              <Calculator className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-aoc-text sm:text-base">
                Manual AOC Reversal Calculator
              </h2>
              <p className="text-[11px] text-aoc-muted">
                Compute EOS, EOR, Break-evens, Implied Move &amp; Intraday Flow Bias
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleLoadAtm}
              disabled={!snapshot}
              title={!snapshot ? 'Connect Upstox API to load live ATM values' : 'Load live ATM strike values'}
              className="flex items-center gap-1 rounded-lg border border-aoc-gold/45 bg-aoc-gold/15 px-2.5 py-1 text-[11px] font-semibold text-aoc-gold transition hover:bg-aoc-gold/25 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Zap className="h-3 w-3" />
              Load ATM
            </button>
            {snapshot && selectedStrike !== null && (
              <button
                type="button"
                onClick={handleLoadSelected}
                className="rounded-lg border border-aoc-border bg-aoc-bg px-2.5 py-1 text-[11px] font-semibold text-aoc-text transition hover:border-aoc-gold/50 hover:text-aoc-gold"
              >
                Load {formatNumber(selectedStrike, 0)}
              </button>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center gap-1 rounded-lg border border-aoc-border bg-aoc-bg px-2.5 py-1 text-[11px] font-semibold text-aoc-muted transition hover:text-aoc-text"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close calculator modal"
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg border border-aoc-border bg-aoc-bg text-aoc-muted transition hover:border-aoc-gold/50 hover:text-aoc-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12">
          {/* Inputs Panel (Left) */}
          <div className="space-y-3 lg:col-span-5">
            {/* Core Parameters */}
            <div className="rounded-xl border border-aoc-border bg-aoc-surface2/60 p-3">
              <h3 className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-aoc-gold">
                Market Parameters
              </h3>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div>
                  <label htmlFor="calc-step" className={LABEL_CLASS}>
                    Symbol Step
                  </label>
                  <input
                    id="calc-step"
                    type="number"
                    min="1"
                    step="any"
                    value={form.step}
                    onChange={(e) => updateField('step', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="calc-spot" className={LABEL_CLASS}>
                    Spot Price
                  </label>
                  <input
                    id="calc-spot"
                    type="number"
                    step="any"
                    placeholder="24250"
                    value={form.spot}
                    onChange={(e) => updateField('spot', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="calc-strike" className={LABEL_CLASS}>
                    Strike Price
                  </label>
                  <input
                    id="calc-strike"
                    type="number"
                    step="any"
                    placeholder="24250"
                    value={form.strike}
                    onChange={(e) => updateField('strike', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="calc-dte" className={LABEL_CLASS}>
                    DTE (Days)
                  </label>
                  <input
                    id="calc-dte"
                    type="number"
                    min="0.25"
                    step="any"
                    value={form.dte}
                    onChange={(e) => updateField('dte', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="calc-iv" className={LABEL_CLASS}>
                    Implied Volatility (IV %)
                  </label>
                  <input
                    id="calc-iv"
                    type="number"
                    min="0.5"
                    step="0.1"
                    value={form.iv}
                    onChange={(e) => updateField('iv', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </div>

            {/* Call Side Inputs — Crimson */}
            <div className="rounded-xl border border-red-600/30 bg-red-600/[0.05] p-3">
              <h3 className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
                Call Side (CE) · Resistance
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="calc-call-ltp" className={LABEL_CLASS}>
                    Call LTP (₹)
                  </label>
                  <input
                    id="calc-call-ltp"
                    type="number"
                    min="0"
                    step="0.05"
                    value={form.callLtp}
                    onChange={(e) => updateField('callLtp', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="calc-call-oi" className={LABEL_CLASS}>
                    Call OI
                  </label>
                  <input
                    id="calc-call-oi"
                    type="number"
                    min="0"
                    step="1"
                    value={form.callOi}
                    onChange={(e) => updateField('callOi', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="calc-call-chg-oi" className={LABEL_CLASS}>
                    Call Chg in OI
                  </label>
                  <input
                    id="calc-call-chg-oi"
                    type="number"
                    step="1"
                    value={form.callChgOi}
                    onChange={(e) => updateField('callChgOi', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="calc-call-vol" className={LABEL_CLASS}>
                    Call Volume
                  </label>
                  <input
                    id="calc-call-vol"
                    type="number"
                    min="0"
                    step="1"
                    value={form.callVolume}
                    onChange={(e) => updateField('callVolume', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </div>

            {/* Put Side Inputs — Forest Green */}
            <div className="rounded-xl border border-green-600/30 bg-green-600/[0.05] p-3">
              <h3 className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-green-700 dark:text-green-400">
                Put Side (PE) · Support
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="calc-put-ltp" className={LABEL_CLASS}>
                    Put LTP (₹)
                  </label>
                  <input
                    id="calc-put-ltp"
                    type="number"
                    min="0"
                    step="0.05"
                    value={form.putLtp}
                    onChange={(e) => updateField('putLtp', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="calc-put-oi" className={LABEL_CLASS}>
                    Put OI
                  </label>
                  <input
                    id="calc-put-oi"
                    type="number"
                    min="0"
                    step="1"
                    value={form.putOi}
                    onChange={(e) => updateField('putOi', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="calc-put-chg-oi" className={LABEL_CLASS}>
                    Put Chg in OI
                  </label>
                  <input
                    id="calc-put-chg-oi"
                    type="number"
                    step="1"
                    value={form.putChgOi}
                    onChange={(e) => updateField('putChgOi', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="calc-put-vol" className={LABEL_CLASS}>
                    Put Volume
                  </label>
                  <input
                    id="calc-put-vol"
                    type="number"
                    min="0"
                    step="1"
                    value={form.putVolume}
                    onChange={(e) => updateField('putVolume', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Outputs Panel (Right) */}
          <div className="space-y-3 lg:col-span-7">
            {!calculation.valid || !calculation.result || !calculation.flow ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-aoc-border bg-aoc-surface2/50 p-6 text-center">
                <Info className="h-8 w-8 text-aoc-gold" />
                <p className="mt-2 text-sm font-semibold text-aoc-text">
                  Enter valid positive values
                </p>
                <p className="mt-1 max-w-sm text-xs text-aoc-muted">
                  Symbol Step, Spot Price, and Strike Price must be greater than zero.{' '}
                  {snapshot ? (
                    <>
                      Click{' '}
                      <button
                        type="button"
                        onClick={handleLoadAtm}
                        className="font-semibold text-aoc-gold underline"
                      >
                        Load ATM
                      </button>{' '}
                      to populate live Upstox figures instantly.
                    </>
                  ) : (
                    'Enter values manually, or connect Upstox API to auto-fill live chain data.'
                  )}
                </p>
              </div>
            ) : (
              <>
                {/* Primary Output Cards */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-xl border border-green-600/40 bg-green-600/15 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-green-800 dark:text-green-400">
                      EOS (Support)
                    </div>
                    <div className="font-num mt-1 text-lg font-bold text-green-900 dark:text-green-200">
                      {formatINR(calculation.result.eos, 1)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-red-600/40 bg-red-600/15 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-red-800 dark:text-red-400">
                      EOR (Resistance)
                    </div>
                    <div className="font-num mt-1 text-lg font-bold text-red-900 dark:text-red-200">
                      {formatINR(calculation.result.eor, 1)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-aoc-border bg-aoc-surface2/70 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
                      Call Break-even
                    </div>
                    <div className="font-num mt-1 text-base font-bold text-aoc-text">
                      {formatINR(calculation.result.callBreakEven, 1)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-aoc-border bg-aoc-surface2/70 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-green-700 dark:text-green-400">
                      Put Break-even
                    </div>
                    <div className="font-num mt-1 text-base font-bold text-aoc-text">
                      {formatINR(calculation.result.putBreakEven, 1)}
                    </div>
                  </div>
                </div>

                {/* Reversal Zone + Implied Move + Dominance */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-xl border border-aoc-border bg-aoc-surface2/60 p-3 sm:col-span-2">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-aoc-muted">
                      <span>Reversal Zone (Low · Mid · High)</span>
                      <span className="font-num text-aoc-gold">
                        ±{formatNumber(calculation.result.impliedMove, 1)} Implied Move
                      </span>
                    </div>
                    <div className="font-num mt-2 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg border border-aoc-border bg-aoc-bg py-1.5">
                        <div className="font-sans text-[9px] uppercase text-green-700 dark:text-green-400">
                          Low
                        </div>
                        <div className="text-xs font-bold text-aoc-text">
                          {formatNumber(calculation.result.reversalZone.low, 1)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-aoc-gold/45 bg-aoc-gold/15 py-1.5">
                        <div className="font-sans text-[9px] uppercase text-aoc-gold">Midpoint</div>
                        <div className="text-xs font-bold text-aoc-text">
                          {formatNumber(calculation.result.reversalZone.midpoint, 1)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-aoc-border bg-aoc-bg py-1.5">
                        <div className="font-sans text-[9px] uppercase text-red-700 dark:text-red-400">
                          High
                        </div>
                        <div className="text-xs font-bold text-aoc-text">
                          {formatNumber(calculation.result.reversalZone.high, 1)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-aoc-border bg-aoc-surface2/60 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-aoc-muted">
                      Dominant Side
                    </div>
                    <div
                      className={`mt-1.5 text-xs font-bold leading-snug ${
                        calculation.result.dominantSide.includes('Put')
                          ? 'text-green-700 dark:text-green-400'
                          : calculation.result.dominantSide.includes('Call')
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-aoc-gold'
                      }`}
                    >
                      {calculation.result.dominantSide}
                    </div>
                    <div className="font-num mt-1 text-[11px] text-aoc-muted">
                      Strength:{' '}
                      <strong className="text-aoc-text">
                        {calculation.result.strengthPct.toFixed(1)}%
                      </strong>{' '}
                      · PCR{' '}
                      <strong className="text-aoc-text">
                        {calculation.result.pcrAtStrike.toFixed(2)}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Intraday Flow Bias */}
                <div className="rounded-xl border border-aoc-border bg-aoc-surface2/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-aoc-text">
                      Intraday Flow Bias (Chg in OI &amp; Volume)
                    </h3>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                        calculation.flow.flowLabel.includes('Bullish')
                          ? 'border-green-600/35 bg-green-600/15 text-green-700 dark:text-green-400'
                          : calculation.flow.flowLabel.includes('Bearish')
                            ? 'border-red-600/35 bg-red-600/15 text-red-700 dark:text-red-400'
                            : 'border-aoc-gold/40 bg-aoc-gold/15 text-aoc-gold'
                      }`}
                    >
                      {calculation.flow.flowLabel}
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Chg OI Flow Meter */}
                    <div>
                      <div className="font-num flex items-center justify-between text-[11px]">
                        <span className="font-sans text-aoc-muted">Net Chg OI (PE−CE)</span>
                        <span
                          className={`font-bold ${
                            calculation.flow.netChgFlow > 0
                              ? 'text-green-700 dark:text-green-400'
                              : calculation.flow.netChgFlow < 0
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-aoc-text'
                          }`}
                        >
                          {calculation.flow.netChgFlow > 0 ? '+' : ''}
                          {formatCompactOI(calculation.flow.netChgFlow)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-aoc-border">
                        <div
                          className="h-full bg-[#dc2626] transition-all duration-300"
                          style={{ width: `${100 - calculation.flow.chgBiasPct}%` }}
                        />
                        <div
                          className="h-full bg-[#16a34a] transition-all duration-300"
                          style={{ width: `${calculation.flow.chgBiasPct}%` }}
                        />
                      </div>
                      <div className="mt-1 flex justify-between text-[9px] text-aoc-muted">
                        <span>Call Writers</span>
                        <span className="font-num">{calculation.flow.chgBiasPct}% Bullish</span>
                        <span>Put Writers</span>
                      </div>
                    </div>

                    {/* Volume Ratio Meter */}
                    <div>
                      <div className="font-num flex items-center justify-between text-[11px]">
                        <span className="font-sans text-aoc-muted">Vol Ratio (PE / CE)</span>
                        <span className="font-bold text-aoc-text">
                          {calculation.flow.volRatio.toFixed(2)}x
                        </span>
                      </div>
                      <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-aoc-border">
                        <div
                          className="h-full bg-[#dc2626] transition-all duration-300"
                          style={{
                            width: `${calculation.flow.hasVolume ? calculation.flow.callVolShare : 50}%`,
                          }}
                        />
                        <div
                          className="h-full bg-[#16a34a] transition-all duration-300"
                          style={{
                            width: `${calculation.flow.hasVolume ? calculation.flow.putVolShare : 50}%`,
                          }}
                        />
                      </div>
                      <div className="font-num mt-1 flex justify-between text-[9px] text-aoc-muted">
                        <span>CE {calculation.flow.callVolShare.toFixed(0)}%</span>
                        <span>PE {calculation.flow.putVolShare.toFixed(0)}%</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Explanation Bullets */}
                <div className="rounded-xl border border-aoc-border bg-aoc-surface2/60 p-3">
                  <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-aoc-text">
                    <Info className="h-3.5 w-3.5 text-aoc-gold" />
                    How AOC Reversal Works
                  </h3>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-aoc-muted">
                    {calculation.result.explanation.map((line, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-aoc-gold" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
