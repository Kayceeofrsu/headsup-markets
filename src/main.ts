import {
  waitForEvenAppBridge,
  TextContainerProperty,
  CreateStartUpPageContainer,
  TextContainerUpgrade,
  OsEventTypeList,
} from '@evenrealities/even_hub_sdk'

// ---------------------------------------------------------------------------
// HeadsUp Markets — Track 02 Crypto & DeFi
// Glanceable live crypto prices (BTC, ETH, SOL, BNB) + top Polymarket odds
// for Even Realities G2 smart glasses, so a trader can check markets
// without pulling out their phone.
// Read-only: no keys, no funds, no trading from the glasses.
// Data sources (public, no API keys):
//   - CoinGecko free API (primary prices, CORS enabled)
//   - Binance public ticker API (fallback prices)
//   - Polymarket Gamma API (top active markets)
// If an API is unreachable the app keeps showing the last fetched values
// with a timestamp, or a clear offline line if nothing was ever fetched.
// Tap (temple touch) cycles: Prices -> Polymarket -> About.
// Double-tap exits (system exit-confirmation dialog).
// ---------------------------------------------------------------------------

const COINS = [
  { id: 'bitcoin', symbol: 'BTC', binance: 'BTCUSDT' },
  { id: 'ethereum', symbol: 'ETH', binance: 'ETHUSDT' },
  { id: 'solana', symbol: 'SOL', binance: 'SOLUSDT' },
  { id: 'binancecoin', symbol: 'BNB', binance: 'BNBUSDT' },
] as const

const REFRESH_MS = 60_000
const TOP_MARKETS = 4

interface CoinQuote {
  symbol: string
  price: number | null
  change24h: number | null
}

interface PolyMarket {
  question: string
  yesPct: number | null
  volume24h: number
}

const state = {
  screen: 0, // 0 = prices, 1 = polymarket, 2 = about
  coins: COINS.map((c) => ({ symbol: c.symbol, price: null, change24h: null }) as CoinQuote),
  markets: [] as PolyMarket[],
  lastGood: null as Date | null,
  online: false,
}

// --- fetching ---------------------------------------------------------------

async function fetchJson(url: string, timeoutMs = 10_000): Promise<unknown> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return (await res.json()) as unknown
  } finally {
    clearTimeout(timer)
  }
}

async function fetchPricesCoinGecko(): Promise<CoinQuote[]> {
  const ids = COINS.map((c) => c.id).join(',')
  const data = (await fetchJson(
    `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`,
  )) as Record<string, { usd?: number; usd_24h_change?: number }>
  return COINS.map((c) => {
    const row = data[c.id]
    return {
      symbol: c.symbol,
      price: typeof row?.usd === 'number' ? row.usd : null,
      change24h: typeof row?.usd_24h_change === 'number' ? row.usd_24h_change : null,
    }
  })
}

async function fetchPricesBinance(): Promise<CoinQuote[]> {
  const symbols = JSON.stringify(COINS.map((c) => c.binance))
  const data = (await fetchJson(
    `https://api.binance.com/api/v3/ticker/24hr?symbols=${encodeURIComponent(symbols)}`,
  )) as Array<{ symbol?: string; lastPrice?: string; priceChangePercent?: string }>
  const bySymbol = new Map(data.map((d) => [d.symbol ?? '', d]))
  return COINS.map((c) => {
    const d = bySymbol.get(c.binance)
    return {
      symbol: c.symbol,
      price: d?.lastPrice ? parseFloat(d.lastPrice) : null,
      change24h: d?.priceChangePercent ? parseFloat(d.priceChangePercent) : null,
    }
  })
}

async function fetchMarkets(): Promise<PolyMarket[]> {
  const data = (await fetchJson(
    'https://gamma-api.polymarket.com/markets?limit=10&active=true',
  )) as Array<Record<string, unknown>>
  const parsed: PolyMarket[] = []
  for (const m of data) {
    try {
      const question = String(m.question ?? '').trim()
      if (!question) continue
      const outcomes = JSON.parse(String(m.outcomes ?? '["Yes","No"]')) as string[]
      const prices = JSON.parse(String(m.outcomePrices ?? '[]')) as string[]
      const yesIdx = outcomes.findIndex((o) => o.toLowerCase() === 'yes')
      const yesRaw = yesIdx >= 0 ? prices[yesIdx] : prices[0]
      const yesPct = yesRaw !== undefined ? parseFloat(yesRaw) * 100 : null
      const volume24h = parseFloat(String(m.volume24h ?? '0')) || 0
      parsed.push({ question, yesPct: Number.isFinite(yesPct) ? yesPct : null, volume24h })
    } catch {
      // Skip malformed market rows; the rest still render.
    }
  }
  parsed.sort((a, b) => b.volume24h - a.volume24h)
  return parsed.slice(0, TOP_MARKETS)
}

async function refreshData(): Promise<void> {
  let fresh = false

  // Prices: CoinGecko first, Binance fallback.
  let gotPrices = false
  try {
    const quotes = await fetchPricesCoinGecko()
    if (quotes.some((q) => q.price !== null)) {
      state.coins = quotes
      gotPrices = true
    }
  } catch {
    // Fall through to Binance.
  }
  if (!gotPrices) {
    try {
      const fallback = await fetchPricesBinance()
      if (fallback.some((q) => q.price !== null)) {
        state.coins = fallback
        gotPrices = true
      }
    } catch {
      // Keep previous values; footer will say offline.
    }
  }
  if (gotPrices) fresh = true

  // Polymarket odds.
  try {
    const markets = await fetchMarkets()
    if (markets.length > 0) {
      state.markets = markets
      fresh = true
    }
  } catch {
    // Keep previous markets; footer will say offline.
  }

  state.online = fresh
  if (fresh) state.lastGood = new Date()
}

// --- formatting -------------------------------------------------------------

function fmtPrice(p: number | null): string {
  if (p === null || !Number.isFinite(p)) return '---'
  if (p >= 1000) return '$' + Math.round(p).toLocaleString('en-US')
  return '$' + p.toFixed(2)
}

function fmtChange(c: number | null): string {
  if (c === null || !Number.isFinite(c)) return ''
  return `${c >= 0 ? '+' : ''}${c.toFixed(1)}%`
}

function fmtTime(d: Date): string {
  return d.toLocaleTimeString('en-GB', { hour12: false })
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 3) + '...' : s
}

function footer(): string {
  if (state.online && state.lastGood) return `Updated ${fmtTime(state.lastGood)}`
  if (state.lastGood) return `Offline - last ${fmtTime(state.lastGood)}`
  return 'Offline - no data yet'
}

// --- screens ----------------------------------------------------------------

function renderPrices(): string {
  const lines = ['HEADSUP MARKETS']
  for (const c of state.coins) {
    const chg = fmtChange(c.change24h)
    lines.push(`${c.symbol} ${fmtPrice(c.price)}${chg ? ' ' + chg : ''}`)
  }
  lines.push(footer(), 'Tap: Polymarket >')
  return lines.join('\n')
}

function renderMarkets(): string {
  const lines = ['TOP POLYMARKET ODDS']
  if (state.markets.length === 0) {
    lines.push('No markets loaded yet.', 'Check connection,', 'then tap to retry.')
  } else {
    state.markets.forEach((m, i) => {
      lines.push(`${i + 1}. ${truncate(m.question, 30)}`)
      lines.push(`   Yes ${m.yesPct !== null ? Math.round(m.yesPct) + '%' : '---'}`)
    })
  }
  lines.push(footer(), 'Tap: About >')
  return lines.join('\n')
}

function renderAbout(): string {
  return [
    'HEADSUP MARKETS',
    'Track 02: Crypto & DeFi',
    'Live prices + top',
    'Polymarket odds.',
    'Read-only. No keys.',
    'No trading.',
    'Built 29 Nov 2026.',
    'Tap: Prices >',
  ].join('\n')
}

const SCREENS = [renderPrices, renderMarkets, renderAbout]

// --- rendering ---------------------------------------------------------------

type Bridge = Awaited<ReturnType<typeof waitForEvenAppBridge>>

let bridge: Bridge | null = null
let bridgeReady = false

function render(): void {
  const text = SCREENS[state.screen]()
  // Browser-only preview of the same 576x288 text.
  const pre = document.getElementById('screen')
  if (pre) pre.textContent = text
  // Glasses display via the SDK bridge.
  if (bridgeReady && bridge) {
    void bridge.textContainerUpgrade(
      new TextContainerUpgrade({
        containerID: 1,
        containerName: 'main',
        content: text,
      }),
    )
  }
}

function nextScreen(): void {
  state.screen = (state.screen + 1) % SCREENS.length
  render()
}

// CLICK_EVENT is 0, and protobuf omits zero-value fields on the wire, so a
// single tap arrives as an envelope whose `eventType` is `undefined`. The
// default has to be resolved INSIDE the envelope check.
function eventTypeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

async function initBridge(): Promise<void> {
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000))
    bridge = await Promise.race([waitForEvenAppBridge(), timeout])
  } catch {
    bridge = null
  }
  if (!bridge) return // Plain browser: DOM preview only, no bridge.
  const b = bridge
  const result = await b.createStartUpPageContainer(
    new CreateStartUpPageContainer({
      containerTotalNum: 1,
      textObject: [
        new TextContainerProperty({
          xPosition: 0,
          yPosition: 0,
          width: 576,
          height: 288,
          borderWidth: 0,
          borderColor: 5,
          paddingLength: 4,
          containerID: 1,
          containerName: 'main',
          content: 'HEADSUP MARKETS\nLoading live prices...',
          isEventCapture: 1,
        }),
      ],
    }),
  )
  if (result !== 0) {
    console.error('createStartUpPageContainer failed:', result)
    bridge = null
    return
  }
  bridgeReady = true
  const unsubscribe = b.onEvenHubEvent((event) => {
    const sysType = eventTypeOf(event.sysEvent)
    const textType = eventTypeOf(event.textEvent)
    // Double-tap exits first, so the user can always leave the app.
    if (
      sysType === OsEventTypeList.DOUBLE_CLICK_EVENT ||
      textType === OsEventTypeList.DOUBLE_CLICK_EVENT
    ) {
      b.shutDownPageContainer(1)
      return
    }
    if (sysType === OsEventTypeList.CLICK_EVENT || textType === OsEventTypeList.CLICK_EVENT) {
      nextScreen()
      return
    }
    if (
      sysType === OsEventTypeList.SYSTEM_EXIT_EVENT ||
      sysType === OsEventTypeList.ABNORMAL_EXIT_EVENT
    ) {
      unsubscribe()
    }
  })
}

async function main(): Promise<void> {
  render()
  await initBridge()
  // Plain browser only (no bridge): let a click on the preview cycle
  // screens, mirroring the temple tap on glasses.
  if (!bridgeReady) {
    document.getElementById('preview')?.addEventListener('click', nextScreen)
  }
  await refreshData()
  render()
  setInterval(async () => {
    await refreshData()
    render()
  }, REFRESH_MS)
}

void main()
