<p align="right"><a href="./README.md">简体中文</a> · <strong>English</strong></p>

# Lemon Market Notes | Lemon 美股手记

Live site: [https://lemonhouse.app](https://lemonhouse.app/?lang=en) ([中文](https://lemonhouse.app)) · [Archive](https://lemonhouse.app/archive.html?lang=en) · [Stock Research](https://lemonhouse.app/stock.html?symbol=NVDA&lang=en) · [Risk Simulator](https://lemonhouse.app/simulator.html?lang=en) · [About & Disclaimer](https://lemonhouse.app/about.html?lang=en) · [RSS](https://lemonhouse.app/feed.xml)

A static personal website hosted on GitHub Pages archiving US equity research, weekly market playbooks, midweek recaps, and market dashboards for the WeChat Official Account 「东左耳清濛」 by **Lemon (清濛)**. Every page includes a `中 / EN` toggle button in the top-right corner for instant bilingual UI switching.

## Highlights & Structure

- **Bilingual UI (`中 / EN`)**: Powered by `i18n.js` and `articles/article-ui.js`. Defaults to Simplified Chinese with a persistent top-right language switcher (`localStorage` + `?lang=en` / `?lang=zh` query parameter support without changing canonical URLs). Site chrome, dashboards, macro/earnings calendar, About page, and the latest seven homepage card summaries switch cleanly between Chinese and English; full historical WeChat post bodies remain archived in their original Chinese.
- **Leveraged ETF & Terminal Wealth Risk Simulator**: `simulator.html` (powered by `simulator-engine.js`) compares 1x / 2x / 3x daily-rebalanced ETFs (`QQQ/TQQQ`, `SPY/UPRO`, `SOXX/SOXL`) via paired Monte Carlo simulations and analytical Ito drift decomposition — visualizing the Time Diversification Paradox, continuous-time Kelly leverage frontier, drag breakdown (volatility, borrowing cost, fees), and 4 deterministic path-dependence stress regimes, with shareable scenario URLs and CSV export.
- **US Market Notes**: Twice-weekly earnings breakdowns, sector rotation notes, valuation gates, and post-event call reviews.
- **Daily Market Data**: Reads `data/stocks.json` for a tracked watchlist including `SPX`, `SPY`, `QQQ`, `SPCX`, `MU`, `NVDA`, `AAPL`, `MSFT`, `GOOGL`, `AMZN`, `META`, `TSLA`, `AMD`, `AVGO`, `PLTR`, and `TSM`.
- **Lemon Brand Identity**: Dark editorial + market-terminal design system built around `lemon.png` / `lemon-logo.webp`.
- **Searchable Archive**: `archive.html` supports full-text keyword search, ticker, topic, month, and type filters plus chronological sorting with shareable filter URLs. The homepage displays the seven most recent issues.
- **Per-Ticker Research Pages**: `stock.html?symbol=NVDA` aggregates historical articles, dated support/resistance tables extracted from original posts, live/snapshot quotes, and curated upcoming events.
- **Standalone Articles**: Archived WeChat posts live under `articles/` with a shared dark reading shell (`assets/lemon-core.css`, `articles/article-dark.css`, `articles/article-ui.js`).
- **Toronto Weather & FX**: Displays current Toronto weather via keyless Open-Meteo (with `wttr.in` fallback) and `USD/CAD` / `CAD/CNY` exchange rates in the footer.
- **Macro Risk Radar**: Pulls `VIX`, `US10Y`, `DXY`, `WTI`, and `GOLD` via a Cloudflare Worker proxy and computes visual radar plots and pressure signals.
- **Earnings & Macro Calendar**: Maintained in `market-calendar.js` (`marketCalendarEvents`) with bilingual `titleEn` / `focusEn` / `tagsEn` fields, shared between the homepage and stock pages. Only confirmed key dates are listed.
- **Crypto Prices**: Live `BTC` and `ETH` quotes in `CAD` (CoinGecko / Coinbase fallbacks).
- **Contact Form**: Formspree-backed email & message form with client-side validation and bilingual status messages (`contact-form.js`).

## Stock Data Updates

`scripts/update_stock_data.py` fetches the past 5 trading sessions from the Yahoo Finance chart endpoint, calculates the latest close, change, percent change, and volume, and writes `data/stocks.json`.

GitHub Actions (`.github/workflows/update-stock-data.yml`) runs roughly hourly during US trading hours with a next-morning end-of-day refresh, and can also be triggered manually.

Run locally:

```powershell
py scripts/update_stock_data.py
```

Edit `WATCHLIST` in `scripts/update_stock_data.py` to change tracked tickers.

## Adding a New Article

Place new articles in `articles/` using the filename format `YYYY-MM-DD-slug.html`, keep body content inside `<article>`, preserve `<title>`, meta description, and the original WeChat link, and update the `#articles` section on `index.html`.

Rebuild the search index, feeds, and run verification:

```powershell
py scripts/build_content_index.py
py scripts/build_feeds.py
py -m unittest discover -s tests -p "test_*.py"
npm run test:contact
```

`data/research.json` holds the full-text search index, ticker links, topic tags, and explicitly labeled support/resistance tables without modifying article prose or existing URLs. Support/resistance extraction only parses tables containing both support and resistance columns and never guesses numbers from prose.

When new articles are pushed to `main`, `.github/workflows/update-content-index.yml` automatically rebuilds and commits the index.

Browser E2E tests: install Playwright (or point `PLAYWRIGHT_EXECUTABLE_PATH` at a local Chrome binary) and run `node tests/research-browser.cjs`. It launches and tears down a local temporary static server automatically (`PLAYWRIGHT_MODULE` and `TEST_ARTIFACTS` are optional overrides).

WeChat QR code image lives at `qrcode.jpg` in the repository root and is shared across the homepage, `about.html`, and article sidebars.

<details>
<summary>Archived articles (49 posts, original Chinese)</summary>

- `articles/2026-12-07-23h-trading-fomc-nvda-10q-week.html`
- `articles/2026-12-02-midweek-flows-options-yields.html`
- `articles/2026-11-29-rebound-or-bull-trap-week.html`
- `articles/2026-11-25-thanksgiving-deep-v-ai-risk.html`
- `articles/2026-11-22-thanksgiving-week-pce-gold.html`
- `articles/2026-11-18-midweek-nvda-ant-ipo.html`
- `articles/2026-11-16-nvda-fed-ipo-week.html`
- `articles/2026-11-11-midweek-gossip-risk.html`
- `articles/2026-11-08-cpi-ai-earnings-volatility.html`
- `articles/2026-11-04-midweek-ai-regulation-cashflow.html`
- `articles/2026-11-01-election-amd-jobs-week.html`
- `articles/2026-10-28-midweek-rates-ai-earnings.html`
- `articles/2026-10-25-fomc-earnings-gap-up-fade.html`
- `articles/2026-10-21-midweek-tech-earnings-volatility.html`
- `articles/2026-10-18-earnings-rebound-outlook.html`
- `articles/2026-10-14-cpi-ai-financing-selloff.html`
- `articles/2026-10-11-cpi-earnings-week.html`
- `articles/2026-10-07-midweek-bond-auction-ai.html`
- `articles/2026-10-04-ai-concentration-week.html`
- `articles/2026-09-30-midweek-pce-mu-gold.html`
- `articles/2026-09-27-pce-mu-jobs-week.html`
- `articles/2026-09-23-midweek-yields-ai-levels.html`
- `articles/2026-09-20-tech-rebound-gold-defense.html`
- `articles/2026-09-15-fed-48h-defense-guide.html`
- `articles/2026-09-13-fomc-oil-ai-valuation.html`
- `articles/2026-09-09-midweek-cpi-oil-rates.html`
- `articles/2026-09-07-cpi-oil-ai-rotation.html`
- `articles/2026-09-02-midweek-jobs-gold-ai.html`
- `articles/2026-08-30-jobs-rates-oil-ai.html`
- `articles/2026-08-26-nvda-ai-demand-financing.html`
- `articles/2026-08-23-pce-nvda-ai-capex.html`
- `articles/2026-08-19-treasury-buyback-yields-gold-ai.html`
- `articles/2026-08-16-10y-retail-earnings-oil.html`
- `articles/2026-08-12-midweek-ai-bottleneck-burry.html`
- `articles/2026-08-10-market-recap-cpi-ai-compute-finance.html`
- `articles/2026-08-09-cpi-brent-10y-ai-second-test.html`
- `articles/2026-08-05-midweek-dow-record-capex.html`
- `articles/2026-08-02-oil-cooling-jobs-rates-cashflow.html`
- `articles/2026-07-29-midweek-bloodbath-model.html`
- `articles/2026-07-26-fomc-gdp-pce-ai-cashflow.html`
- `articles/2026-07-22-google-cloud-cash-flow.html`
- `articles/2026-07-19-oil-earnings-ai-stopfall.html`
- `articles/2026-07-12-oil-inflation-ai-orders.html`
- `articles/2026-07-07-midweek-rotation.html`
- `articles/2026-07-05-weekly-script-ai-rotation.html`
- `articles/2026-06-28-ai-power-infrastructure.html`
- `articles/2026-06-24-mu-pce-exam.html`
- `articles/2026-06-23-midweek-mu-earnings.html`
- `articles/2026-06-21-ai-hardware-week.html`

</details>

## Near-Real-Time Quote Proxy

Both the homepage and stock research pages load `data/stocks.json` first and then refresh from a Cloudflare Worker proxy every 30 seconds while visible. If the live endpoint fails, the daily snapshot stays visible with a status notice (missing prices are never rendered as zero).

- Worker template: `workers/yahoo-quote-proxy.js`
- Configure the endpoint in `site-config.js`:

```js
const LEMON_CONFIG = Object.freeze({ quoteEndpoint: "https://api.lemonhouse.app/" });
```

Request format:

```text
https://api.lemonhouse.app/?symbols=SPX,SPY,QQQ,SPCX,MU,NVDA,AAPL,MSFT,GOOGL,AMZN,META,TSLA,AMD,AVGO,PLTR,TSM
```

## Visitor Counter

The footer tracks page views and anonymous visitors via `workers/visitor-counter.js` backed by Cloudflare KV (`VISITOR_COUNTER` binding):

- `POST /hit`: records a visit
- `GET /stats`: reads current totals

Configure `VISITOR_COUNTER_ENDPOINT` in `app.js`. No IP addresses are stored — only an anonymous browser-generated visitor ID in `localStorage`.

## Delayed Options Activity Radar

`scripts/update_options_flow_live.py` collects intraday cumulative Call/Put volume and open interest from delayed Cboe option-chain snapshots into `data/options-flow.json` roughly hourly during US market hours via GitHub Actions. If Cboe snapshots fail, `scripts/update_options_flow.py` falls back to official OCC end-of-day totals.

Displayed metrics:

- Estimated Call & Put underlying notional (`contracts × delayed spot price × 100`, not option premium)
- Call/Put volume ratio
- Total volume / prior open interest (`Vol/OI`)
- OI-weighted days to expiration (`DTE`)
- Composite activity score combining `Vol/OI`, relative volume, notional, skew, and `DTE`

These figures are delayed snapshots and do not identify aggressor side or institutional ownership.

## Deployment & License

All assets are static and deploy directly via GitHub Pages (custom domain configured in `CNAME` → `lemonhouse.app`).

The refresh icon uses Lucide `refresh-cw` (see `assets/LUCIDE-LICENSE`). Content is for personal study and archival purposes only and does not constitute investment advice.
