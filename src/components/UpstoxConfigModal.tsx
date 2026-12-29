import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Plug,
  Trash2,
  X,
} from 'lucide-react';
import {
  SYMBOLS,
  testUpstoxConnection,
  type UpstoxConnectionTestResult,
} from '../services/upstoxFeed';
import type { SymbolId, UpstoxConfig } from '../types/market';

interface UpstoxConfigModalProps {
  isOpen: boolean;
  config: UpstoxConfig;
  symbol: SymbolId;
  customKey: string;
  onClose: () => void;
  onApplyConfig: (next: Partial<UpstoxConfig>) => void;
  onSetCustomKey: (instrumentKey: string | null, label?: string) => void;
  onDisconnect: () => void;
}

const POLL_INTERVAL_OPTIONS: { value: number; label: string }[] = [
  { value: 3000, label: '3s (Fast)' },
  { value: 5000, label: '5s (Balanced)' },
  { value: 10000, label: '10s (Light)' },
  { value: 30000, label: '30s (Low usage)' },
  { value: 0, label: 'Manual only' },
];

const INPUT_CLASS =
  'w-full rounded-lg border border-aoc-border bg-aoc-bg px-3 py-2 text-xs font-medium text-aoc-text outline-none transition placeholder:text-aoc-muted/70 focus:border-aoc-gold focus:ring-1 focus:ring-aoc-gold/40';

const LABEL_CLASS =
  'mb-1 block text-[10px] font-semibold uppercase tracking-wider text-aoc-muted';

export function UpstoxConfigModal({
  isOpen,
  config,
  symbol,
  customKey,
  onClose,
  onApplyConfig,
  onSetCustomKey,
  onDisconnect,
}: UpstoxConfigModalProps) {
  const [accessToken, setAccessToken] = useState(config.accessToken);
  const [showToken, setShowToken] = useState(false);
  const [rememberToken, setRememberToken] = useState(config.rememberToken);
  const [apiBase, setApiBase] = useState(config.apiBase);
  const [pollIntervalMs, setPollIntervalMs] = useState(config.pollIntervalMs);
  const [customKeyDraft, setCustomKeyDraft] = useState(customKey);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<UpstoxConnectionTestResult | null>(null);

  useEffect(() => {
    if (isOpen) {
      setAccessToken(config.accessToken);
      setRememberToken(config.rememberToken);
      setApiBase(config.apiBase || '/api/upstox');
      setPollIntervalMs(config.pollIntervalMs);
      setCustomKeyDraft(customKey);
      setShowToken(false);
      setTestResult(null);
    }
  }, [isOpen, config, customKey]);

  if (!isOpen) return null;

  const targetInstrumentKey = customKeyDraft.trim() || SYMBOLS[symbol].instrumentKey;

  const handleTest = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const result = await testUpstoxConnection(
        {
          accessToken: accessToken.trim(),
          apiBase: apiBase.trim() || '/api/upstox',
          pollIntervalMs,
          rememberToken,
        },
        targetInstrumentKey,
      );
      setTestResult(result);
    } finally {
      setIsTesting(false);
    }
  };

  const handleApplyCustomKey = () => {
    const trimmed = customKeyDraft.trim();
    onSetCustomKey(trimmed || null);
    setTestResult(null);
  };

  const handleClearCustomKey = () => {
    setCustomKeyDraft('');
    onSetCustomKey(null);
    setTestResult(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCustom = customKeyDraft.trim();
    if (trimmedCustom !== customKey) {
      onSetCustomKey(trimmedCustom || null);
    }
    onApplyConfig({
      accessToken: accessToken.trim(),
      apiBase: apiBase.trim() || '/api/upstox',
      pollIntervalMs,
      rememberToken,
    });
    onClose();
  };

  const handleDisconnect = () => {
    onDisconnect();
    setAccessToken('');
    setRememberToken(false);
    setTestResult(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Upstox API v2 Configuration"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-aoc-border bg-aoc-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-aoc-border bg-aoc-surface2/80 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-aoc-gold/45 bg-aoc-gold/15 text-aoc-gold">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-aoc-text sm:text-base">
                Upstox API v2 Connection
              </h2>
              <p className="text-[11px] text-aoc-muted">
                Live NSE &amp; BSE option chains — zero simulated data
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Upstox configuration"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-aoc-border bg-aoc-bg text-aoc-muted transition hover:border-aoc-gold/50 hover:text-aoc-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* Access Token */}
          <div>
            <label htmlFor="upstox-access-token" className={LABEL_CLASS}>
              Access Token (Bearer)
            </label>
            <div className="relative">
              <input
                id="upstox-access-token"
                type={showToken ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                placeholder="Paste your daily Upstox v2 access token"
                value={accessToken}
                onChange={(e) => {
                  setAccessToken(e.target.value);
                  setTestResult(null);
                }}
                className={`${INPUT_CLASS} font-num pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowToken((prev) => !prev)}
                aria-label={showToken ? 'Hide access token' : 'Show access token'}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-aoc-muted transition hover:text-aoc-text"
              >
                {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-aoc-muted">
              Upstox access tokens expire daily at <span className="font-semibold text-aoc-text">3:30 AM IST</span>. Generate a fresh token each trading session from the Upstox Developer Console.
            </p>
          </div>

          {/* Remember Token Checkbox */}
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-aoc-border bg-aoc-surface2/60 p-3 text-xs transition hover:border-aoc-gold/40">
            <input
              type="checkbox"
              checked={rememberToken}
              onChange={(e) => setRememberToken(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 rounded border-aoc-border accent-[#D9A64A]"
            />
            <div>
              <div className="font-semibold text-aoc-text">
                Remember token in this browser (<code className="font-num text-[11px] text-aoc-gold">localStorage</code>)
              </div>
              <div className="mt-0.5 text-[11px] text-aoc-muted">
                Leave unchecked to store only in <code className="font-num text-[10px]">sessionStorage</code> (cleared when the tab closes — recommended).
              </div>
            </div>
          </label>

          {/* API Base URL & Poll Interval */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="upstox-api-base" className={LABEL_CLASS}>
                API Base URL
              </label>
              <input
                id="upstox-api-base"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="/api/upstox"
                value={apiBase}
                onChange={(e) => {
                  setApiBase(e.target.value);
                  setTestResult(null);
                }}
                className={`${INPUT_CLASS} font-num`}
              />
              <p className="mt-1 text-[10px] text-aoc-muted">
                Defaults to <code className="font-num">/api/upstox</code> via Vite dev proxy, or point to your own backend proxy.
              </p>
            </div>

            <div>
              <label htmlFor="upstox-poll-interval" className={LABEL_CLASS}>
                Auto-Refresh Interval
              </label>
              <select
                id="upstox-poll-interval"
                value={pollIntervalMs}
                onChange={(e) => setPollIntervalMs(Number(e.target.value))}
                className={INPUT_CLASS}
              >
                {POLL_INTERVAL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[10px] text-aoc-muted">
                Pause or use manual refresh anytime to avoid rate limits.
              </p>
            </div>
          </div>

          {/* Custom Underlying Key */}
          <div className="rounded-xl border border-aoc-border bg-aoc-surface2/60 p-3">
            <label htmlFor="upstox-custom-key" className={LABEL_CLASS}>
              Custom Underlying Key (Optional)
            </label>
            <div className="flex flex-wrap gap-2 sm:flex-nowrap">
              <input
                id="upstox-custom-key"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="e.g., NSE_EQ|INE002A01018 (RELIANCE F&O)"
                value={customKeyDraft}
                onChange={(e) => {
                  setCustomKeyDraft(e.target.value);
                  setTestResult(null);
                }}
                className={`${INPUT_CLASS} font-num flex-1`}
              />
              <button
                type="button"
                onClick={handleApplyCustomKey}
                disabled={!customKeyDraft.trim()}
                className="shrink-0 rounded-lg border border-aoc-gold/45 bg-aoc-gold/15 px-3 py-1.5 text-xs font-semibold text-aoc-gold transition hover:bg-aoc-gold/25 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Apply
              </button>
              {(customKey || customKeyDraft) && (
                <button
                  type="button"
                  onClick={handleClearCustomKey}
                  className="shrink-0 rounded-lg border border-aoc-border bg-aoc-bg px-3 py-1.5 text-xs font-semibold text-aoc-muted transition hover:border-aoc-gold/40 hover:text-aoc-text"
                >
                  Clear
                </button>
              )}
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-aoc-muted">
              Leave blank to use the selected index (<code className="font-num text-aoc-text">{SYMBOLS[symbol].instrumentKey}</code>). Upstox <code className="font-num">/v2/option/chain</code> supports NSE &amp; BSE indices and F&amp;O stocks — MCX option chains are not supported by this endpoint.
            </p>
          </div>

          {/* Test Result Feedback */}
          {testResult && (
            <div
              role="status"
              className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${
                testResult.ok
                  ? 'border-green-600/40 bg-green-600/10 text-green-800 dark:text-green-300'
                  : 'border-red-600/40 bg-red-600/10 text-red-800 dark:text-red-300'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <div className="min-w-0 leading-relaxed">
                <div className="font-semibold">
                  {testResult.ok ? 'Connection Verified' : 'Connection Failed'}
                </div>
                <div className="mt-0.5 break-words">{testResult.message}</div>
              </div>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-aoc-border pt-3">
            <button
              type="button"
              onClick={handleDisconnect}
              className="flex items-center gap-1.5 rounded-lg border border-red-600/35 bg-red-600/10 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-600/20 dark:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Disconnect &amp; Clear Token
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTest}
                disabled={isTesting || !accessToken.trim()}
                className="flex items-center gap-1.5 rounded-lg border border-aoc-border bg-aoc-surface2 px-3 py-2 text-xs font-semibold text-aoc-text transition hover:border-aoc-gold/50 hover:text-aoc-gold disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isTesting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plug className="h-3.5 w-3.5" />
                )}
                {isTesting ? 'Testing…' : 'Test Connection'}
              </button>

              <button
                type="submit"
                disabled={!accessToken.trim()}
                className="flex items-center gap-1.5 rounded-lg bg-aoc-gold px-4 py-2 text-xs font-bold text-stone-950 shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Save &amp; Connect
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
