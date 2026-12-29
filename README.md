# AOC Calculator — Advance Option Chain

A warm-obsidian & cream trading-terminal-grade **Advance Option Chain (AOC)** analytics dashboard and reversal calculator aligned with `aoccalculator.in` (`v27.2.0`), built with React, TypeScript, Tailwind CSS, and Recharts.

> **Note:** Out of the box, market quotes, intraday price bars, futures basis, and open interest updates are produced by a deterministic + live-ticking Black-Scholes **Simulated Market Feed** (`src/services/marketFeed.ts`). Data is for educational and analytical demonstration only.

## Features

- **7 Symbols Across NSE, BSE & MCX:** `NIFTY`, `BANKNIFTY`, `FINNIFTY`, `MIDCPNIFTY` (NSE), `SENSEX`, `BANKEX` (BSE), and `CRUDEOIL` (MCX) with exchange badges, lot sizes, live spot ticker flashes, and `F-S` futures basis.
- **Warm Obsidian & Cream Theme (`aoc-*` tokens):** Dark mode default (`#12110F` obsidian bg, `#1C1A17` cards, `#3A352D` borders, `#D9A64A` brushed-gold accent) with persistent Light mode (`#FAF8F4` warm cream bg, ivory cards, `#E2DDD2` borders, `#B47814` antique-gold accent) and anti-FOUC `<head>` script.
- **KPI Market Strip:** Spot Price (`F-S` basis), PCR (OI & Chg OI) with bias badge, clickable Max Pain, clickable ATM IV with Net **GEX** proxy, Support (`S1`/`S2` forest green) & Resistance (`R1`/`R2` deep crimson) with `Strong`/`WTT`/`WTB` status chips, and an SVG semi-circular Market Mood gradient gauge (0–100).
- **Authentic AOC Split Option Chain Table:**
  - Deep **crimson** Calls (`CE`) header on the left, warm **taupe** `Strike / PCR` column in the center, deep **forest green** Puts (`PE`) header on the right.
  - **Heatmap Colour Legend:** `100%` highest Call/Put (solid crimson / solid forest green with white text), `2nd Highest` (warm yellow), and `≥75%` of highest (`WTT/WTB`, pale yellow) across `OI`, `OI Chg`, and `Volume` with `% of max` badges.
  - **Cobalt Spot / Futures Divider Row:** Inserted cleanly between the strike below spot and the strike above spot (`F <fut> · Spot <spot> (<chg>) · F-S <basis>`), flanked by live **`SFB` / `SFT` shift pills**.
  - Inline **Time Value (`TV`)** in `LTP / TV` cells, **Black-Scholes Delta (`Δ`)** in `IV / Δ` cells, per-row `PCR`, strike window pills (`±5`, `±10`, `±15`, `All`), `Center on ATM` smooth scroll, and sticky totals footer.
- **Split View Intraday Price Chart:** Toggle `Chain | Split` in the header to view the Option Chain alongside a live Recharts `ComposedChart` with OHLCV tooltips, volume bars, and dashed reference lines for Support (`S`), Resistance (`R`), Spot, and Max Pain (`MP`) plus `SFB`/`SFT` shift pills.
- **Bottom Chain Analytics Bar:** 3-column summary featuring **PCR, CPR & GEX** totals, **Time Value Near Spot** stacked split bar (`TV CE %` / `LTP CE %` / `LTP PE %` / `TV PE %`), **ATM Greeks Summary Table** (`IV`, `Delta`, `Vega`, `Gamma`, `Theta` across `Call`, `Put`, `Diff`), and a recent `SFB`/`SFT` shift strip.
- **Interactive Strike Analytics Drawer:** Click any row (or press `Enter`/`Space`) to inspect Time Value, Intrinsic Value, Black-Scholes Greeks (`Δ`, `Γ`, `Θ`, `V`), Reversal Points & Zone (`Put BE`, `EOS`, `Spot`, `Strike`, `EOR`, `Call BE`), Strike PCR meter, and a Recharts `±5` strike comparison chart (crimson Calls vs forest green Puts).
- **Manual AOC Reversal Calculator Modal:** Pre-fillable from ATM, selected strike, or entered manually. Computes `EOS`, `EOR`, Call/Put Break-evens, Reversal Zone (`Low – Mid – High`), `±Implied Move`, Dominant Side & Strength %, **Intraday Flow Bias** (Chg in OI & Volume ratio), and step-by-step explanation bullets.
- **Live Feed Controls:** Play/Pause live updates and manually step ticks on demand.

## Tech Stack

- **Framework:** React 18.3 + Vite 6
- **Language:** TypeScript 5.7 (strict mode, `noUnusedLocals`, `noUnusedParameters`)
- **Styling:** Tailwind CSS 3.4 (`darkMode: 'class'`)
- **Charts & Icons:** Recharts 2.15, Lucide React 0.469
- **Fonts:** Inter + JetBrains Mono (`tabular-nums`)

## Run Locally

```bash
cd aoc-calculator
npm install
npm run dev
```

To type-check and build for production:

```bash
npm run build
npm run preview
```

## Swapping in a Live WebSocket Feed

All UI components depend solely on the `MarketFeedProvider` interface in `src/types/market.ts` and the `useOptionChain(feed)` hook in `src/hooks/useOptionChain.ts`.

```ts
import type { MarketFeedProvider, OptionChainSnapshot, SnapshotListener, SymbolId } from '../types/market';
import { computeSummaryAndFlags } from '../utils/aocMath';

export class WebSocketMarketFeed implements MarketFeedProvider {
  getSnapshot(symbol?: SymbolId, expiry?: string): OptionChainSnapshot {
    // Return latest snapshot for symbol/expiry
  }
  subscribe(listener: SnapshotListener): () => void {
    // Open WebSocket, transform broker raw rows using computeSummaryAndFlags(...), emit to listeners
    // Return unsubscribe cleanup function
  }
  setPaused(paused: boolean): void { /* pause/buffer incoming messages */ }
  isPaused(): boolean { /* return paused state */ }
  triggerTick(): void { /* optional manual refresh request */ }
  disconnect(): void { /* close WebSocket and clear listeners */ }
}
```

Pass your custom provider directly into `<App />` via `useOptionChain(myLiveFeed)` or replace the exported `marketFeed` singleton in `src/services/marketFeed.ts`.
