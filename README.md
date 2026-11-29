<p align="center"><img src="docs/logo.png" alt="HeadsUp Markets logo" width="240"></p>

# HeadsUp Markets

Live crypto prices and top Polymarket odds on your Even Realities G2 glasses — a glanceable heads-up display for traders. **Track 02: Crypto & DeFi.**

## The problem

A trader watching the market has to pull out their phone every few minutes to check prices and prediction-market odds. That breaks focus — and on the move, it is not always practical.

## Who it is for

Crypto traders and prediction-market watchers who wear Even Realities G2 smart glasses and want a quick, hands-free glance at the market: BTC, ETH, SOL and BNB prices, plus the top Polymarket markets by volume.

## How it works

HeadsUp Markets renders a single text page on the G2's 576×288 heads-up display:

- **Prices** — live USD prices and 24h change for BTC, ETH, SOL and BNB.
- **Polymarket** — the top 4 active Polymarket markets by 24h volume, with the Yes price for each.
- **About** — what the app is and that it is read-only.

Tap the temple (single click) to cycle: Prices → Polymarket → About. Double-tap exits (system exit-confirmation dialog). Prices and odds auto-refresh every 60 seconds.

**Read-only by design:** the app never holds keys, never touches funds and never trades. It only reads public data.

### Data sources (public, no API keys)

- Prices: [CoinGecko free API](https://api.coingecko.com) (primary), [Binance public ticker API](https://api.binance.com) (fallback). If one source fails, the app tries the other.
- Odds: [Polymarket Gamma API](https://gamma-api.polymarket.com) (`/markets?limit=10&active=true`, sorted by 24h volume, top 4 shown).

If all sources are unreachable, the app keeps showing the last fetched values with their timestamp, or a clear `Offline - no data yet` line if nothing was ever fetched. It never shows invented prices.

![Prices screen — live data rendered in the dev preview](docs/screenshots/headsup-prices.png)

*Prices screen captured 29 Nov 2026 from the dev preview (576×288 canvas): BTC $59,533, ETH $1,651, SOL $70.94, BNB $551.98 — real CoinGecko data fetched live. Polymarket and About screens are in `docs/screenshots/`.*

## Setup and run

Requires Node.js 18+ and npm.

```bash
npm install
npm run dev        # Vite dev server on http://localhost:5173
```

### Run in the simulator

```bash
# Terminal 1
npm run dev
# Terminal 2
npx evenhub-simulator http://localhost:5173
```

Click the simulator canvas to cycle screens; double-click to exit.

### Run on real G2 glasses

```bash
npm run dev:network   # binds 0.0.0.0 so your phone can reach it
npx evenhub qr --url "http://<your-lan-ip>:5173"
```

Scan the QR code with the Even App on your phone.

### Package for submission

```bash
npm run build
npx evenhub pack app.json dist -o headsup-markets.ehpk
```

The `.ehpk` is the packaged build submitted with the project (see `app.json` for the manifest: package `com.kayceeofweb3.headsupmarkets`, version 1.0.0).

## Project notes

- Built during the Heads Up: Even Realities Hackathon on **29 November 2026**. No pre-existing code — the app was written from scratch for this hackathon using the official Even Hub quickstart (Vite + TypeScript + `@evenrealities/even_hub_sdk`).
- Display constraints respected: 576×288 canvas, plain text, short lines, no images.
- No credentials, API keys, seed phrases or payments anywhere in the app or repo.

## Author

Kelechi Ogbonna ([@kaycee_of_web3](https://x.com/kaycee_of_web3)) — solo entry.
