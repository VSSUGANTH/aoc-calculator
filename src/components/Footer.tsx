export function Footer() {
  return (
    <footer className="mt-3 border-t border-aoc-border bg-aoc-surface/70 py-3 transition-colors">
      <div className="mx-auto flex max-w-[1680px] flex-col items-center justify-between gap-1.5 px-4 text-[11px] text-aoc-muted sm:flex-row">
        <p className="text-center sm:text-left">
          <span className="font-semibold text-aoc-text">AOC · Advance Option Chain</span> —
          Real broker market data via <span className="font-semibold text-aoc-text">Upstox API v2</span>{' '}
          (zero simulated data). For educational and analytical use only, not investment advice.
        </p>
        <p className="font-num shrink-0 text-[10px] text-aoc-muted">
          <code className="rounded border border-aoc-border bg-aoc-surface2 px-1 py-0.5 text-aoc-gold">
            Upstox v2
          </code>{' '}
          · NSE · BSE
        </p>
      </div>
    </footer>
  );
}
