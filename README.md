# AOC Calculator — Advance Option Chain (Upstox API v2)

A warm-obsidian & cream trading-terminal-grade **Advance Option Chain (AOC)** analytics dashboard and reversal calculator aligned with `aoccalculator.in` (`v27.2.0`), built with React, TypeScript, Tailwind CSS, and Recharts.

> **Zero Simulated Data:** This application connects directly to **Upstox API v2** for real market data, broker Greeks, open interest, bid/ask market depth, POP %, and intraday 1-minute candles. No placeholder prices, synthetic OI, or fallback bars are rendered when unconfigured or disconnected. For educational and analytical use only, not investment advice.

## Features

- **6 NSE & BSE Indices + Custom F&O Underlyings:**
  - `NIFTY` (`NSE_INDEX|Nifty 50`)
  - `BANKNIFTY` (`NSE_INDEX|Nifty Bank`)
  - `FINNIFTY` (`NSE_INDEX|Nifty Fin Service`)
  - `MIDCPNIFTY` (`NSE_INDEX|NIFTY MID SELECT`)
  - `SENSEX` (`BSE_INDEX|SENSEX`)
  - `BANKEX` (`BSE_INDEX|BANKEX`)
  - **Custom Underlying Key:** Query any NSE/BSE F&O stock via Upstox instrument key (e.g., `NSE_EQ|INE002A01018` for RELIANCE).
  - **MCX Limitation:** Upstox `/v2/option/chain` supports NSE & BSE indices and F&O stocks only; MCX commodity option chains are not supported by this endpoint.
- **Warm Obsidian & Cream Theme (`aoc-*` tokens):** Dark mode default (`#12110F` obsidian bg, `#1C1A17` cards, `#3A352D` borders, `#D9A64A` brushed-gold accent) with persistent Light mode (`#FAF8F4` warm cream bg, ivory cards, `#E2DDD2` borders, `#B47814` antique-gold accent).
- **Real Upstox Connection Lifecycle:** Status pill (`UPSTOX LIVE`, `CONNECTING`, `PAUSED`, `API ERROR`, `NOT CONNECTED`), onboarding screen when unconfigured, non-destructive stale-data error banner with `Retry` / `Update Token`, configurable polling interval (`3s`, `5s`, `10s`, `30s`, `Manual only`), and connection tester.
- **KPI Market Strip:** Live Spot Price (with `F-S` basis shown only when futures data is present), PCR (OI & Chg OI), clickable Max Pain, clickable ATM IV with Net **GEX**, Support (`S1`/`S2`) & Resistance (`R1`/`R2`) with `Strong`/`WTT`/`WTB` status chips, and an SVG Market Mood gauge.
- **Authentic AOC Split Option Chain Table:** Deep crimson Calls (`CE`) left, warm taupe `Strike / PCR` center, deep forest green Puts (`PE`) right, heatmap tiers (`100%`, `2nd Highest`, `≥75% WTT/WTB`), cobalt Spot divider row (showing `F-S` only when futures data exists, otherwise Spot + Prev Close), live `SFB`/`SFT` shift pills, strike window pills (`±5`, `±10`, `±15`, `All`), `Center on ATM`, and sticky totals footer.
- **Split View Intraday Chart:** Recharts `ComposedChart` displaying real Upstox 1-minute intraday candles and volume with Support/Resistance/Spot/Max Pain reference lines, plus a clean empty state when Upstox returns no candles (pre-market / holiday).
- **Interactive Strike Analytics Drawer:** Broker Greeks (`Δ`, `Γ`, `Θ`, `V`), Time Value, Intrinsic Value, real Upstox **Bid / Ask (Qty)** & **POP %**, Reversal Points & Zone (`Put BE`, `EOS`, `Spot`, `Strike`, `EOR`, `Call BE`), Strike PCR meter, and `±5` strike comparison chart.
- **Standalone Manual AOC Reversal Calculator:** Accessible even before connecting Upstox. Computes `EOS`, `EOR`, Break-evens, Reversal Zone (`Low – Mid – High`), `±Implied Move`, Dominant Side, Intraday Flow Bias, and step-by-step explanation bullets.

## Upstox API v2 Endpoints Used

All requests are sent via the configurable API base URL (default `/api/upstox`, proxied to `https://api.upstox.com` by Vite during local development) with `Authorization: Bearer <accessToken>`:

- `GET /v2/option/contract?instrument_key={key}` — Active expiries, lot size, strike step (cached 5 min per key).
- `GET /v2/option/chain?instrument_key={key}&expiry_date={YYYY-MM-DD}` — Option chain rows, spot price, OI, Chg OI, volume, IV, Greeks, Bid/Ask depth, POP %.
- `GET /v2/market-quote/quotes?instrument_key={key}` — Spot quote & previous close for daily change calculation.
- `GET /v2/historical-candle/intraday/{key}/1minute` — Intraday 1-minute OHLCV candles (throttled every 30s; gracefully shows empty state when unavailable).

## Vite Dev Proxy & CORS

`vite.config.ts` proxies `/api/upstox` to `https://api.upstox.com` so browser requests avoid CORS blocks during local development:

```ts
server: {
  proxy: {
    '/api/upstox': {
      target: 'https://api.upstox.com',
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/api\/upstox/, ''),
      secure: true,
    },
  },
}
```

For production hosting, point **API Base URL** (in the **Upstox API** modal or via `VITE_UPSTOX_API_BASE`) to your own backend reverse proxy forwarding to `https://api.upstox.com`.

## Environment Variables (`.env.example`)

Copy `.env.example` to `.env.local` if you prefer supplying defaults via environment variables:

```env
# Upstox API v2 proxy base URL (matches vite.config.ts dev proxy)
VITE_UPSTOX_API_BASE=/api/upstox

# Optional local Upstox access token for development (Upstox tokens expire daily).
# NEVER commit a real token to version control.
VITE_UPSTOX_ACCESS_TOKEN=
```

> **Daily Token Expiry:** Upstox access tokens expire daily at **3:30 AM IST**. You must generate a fresh token each trading session from the Upstox Developer Console. In the UI, leaving **"Remember token in this browser"** unchecked stores the token only in `sessionStorage` (recommended).

## Run & Build

```bash
cd aoc-calculator
npm install
npm run dev
```

Type-check and build for production:

```bash
npm run build
npm run preview
```

## Tech Stack

- **Framework:** React 18.3 + Vite 6
- **Language:** TypeScript 5.7 (strict mode)
- **Styling:** Tailwind CSS 3.4 (`darkMode: 'class'`)
- **Charts & Icons:** Recharts 2.15, Lucide React 0.469
- **Fonts:** Inter + JetBrains Mono (`tabular-nums`)
