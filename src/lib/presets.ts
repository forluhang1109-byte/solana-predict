// Curated market presets: real, near-term, independently verifiable crypto
// events. Prices below are the market levels as of 2026-12-08 ~11:00 CST
// (BTC ≈ $47,300 after a ~20% weekly drop; SOL ≈ $59.30 after ~18% weekly),
// so every threshold is live — none is already decided.
// Verification sources are public pages anyone can open; the market creator
// resolves manually against them (no oracle in this build — see README).

export interface MarketPreset {
  id: string;
  /** On-chain name, 1..64 bytes. Keep it short. */
  name: string;
  question: string;
  verify: string;
  verifyUrl: string;
  category: string;
  /** ISO expiry; duration is computed from "now" at creation time. */
  expiresAt: string;
  initialPriceBps: number;
  depositUsdc: number;
}

export const PRESETS: MarketPreset[] = [
  {
    id: "btc-50k",
    name: "BTC back above $50,000 by Dec 15?",
    question: "Will Bitcoin close back above $50,000 at any point before Dec 15, 2026?",
    verify:
      "YES wins if any daily close (UTC) on CoinGecko / Binance BTC/USDT prints above $50,000 before the deadline. BTC is at ~$47,300 on Dec 8 after falling ~20% in a week — the level is live, not decided.",
    verifyUrl: "https://www.coingecko.com/en/coins/bitcoin",
    category: "BTC",
    expiresAt: "2026-12-15T16:00:00+08:00",
    initialPriceBps: 4200,
    depositUsdc: 50,
  },
  {
    id: "sol-70",
    name: "SOL back above $70 by Dec 15?",
    question: "Will Solana trade above $70 at any point before Dec 15, 2026?",
    verify:
      "YES wins if SOL/USDT prints above $70 on Binance before the deadline. SOL is at ~$59.30 on Dec 8 after falling ~18% in a week — the level is live, not decided.",
    verifyUrl: "https://www.coingecko.com/en/coins/solana",
    category: "SOL",
    expiresAt: "2026-12-15T16:00:00+08:00",
    initialPriceBps: 3800,
    depositUsdc: 50,
  },
  {
    id: "btc-45k",
    name: "BTC below $45,000 before Dec 15?",
    question: "Will Bitcoin trade below $45,000 at any point before Dec 15, 2026?",
    verify:
      "YES wins if BTC/USDT prints below $45,000 on Binance before the deadline. BTC is at ~$47,300 on Dec 8 — about 5% above the level.",
    verifyUrl: "https://www.coingecko.com/en/coins/bitcoin",
    category: "BTC",
    expiresAt: "2026-12-15T16:00:00+08:00",
    initialPriceBps: 3500,
    depositUsdc: 50,
  },
  {
    id: "sol-uptime",
    name: "Solana: zero outages before Dec 15?",
    question: "Will the Solana network run with zero reported outages through Dec 15, 2026?",
    verify:
      "YES wins if status.solana.com shows no outage incident between market creation and the deadline. This is the Solana-ecosystem market: traders on Solana betting on Solana itself.",
    verifyUrl: "https://status.solana.com",
    category: "SOL ecosystem",
    expiresAt: "2026-12-15T16:00:00+08:00",
    initialPriceBps: 7500,
    depositUsdc: 50,
  },
  {
    id: "etf-flows",
    name: "US BTC ETFs: net inflows this week?",
    question: "Will US spot Bitcoin ETFs record net inflows for the trading week ending Dec 12, 2026?",
    verify:
      "YES wins if the Farside Investors Bitcoin ETF flow table shows a positive total net flow for the week ending Dec 12. Flows were negative on Dec 1–4 (-$314M, +$190M, -$716M, -$536M), so the week is genuinely open.",
    verifyUrl: "https://farside.co.uk/bitcoin-etf-flow-all-data/",
    category: "BTC",
    expiresAt: "2026-12-13T16:00:00+08:00",
    initialPriceBps: 4500,
    depositUsdc: 50,
  },
  {
    id: "demo-10min",
    name: "DEMO: 10-minute market — YES?",
    question:
      "Demo market: resolves 10 minutes after creation. Buy YES or NO, watch the price move, then the creator resolves it and winners claim.",
    verify:
      "Demo only — the creator resolves it YES or NO by hand after expiry so the full loop (trade → resolve → claim) can be walked in ~11 minutes. Use this one in front of judges.",
    verifyUrl: "",
    category: "Demo",
    expiresAt: "", // duration is fixed below
    initialPriceBps: 5000,
    depositUsdc: 50,
  },
];

export const DEMO_DURATION_SECS = 600; // 10 minutes

export function durationSecsForPreset(p: MarketPreset, nowMs = Date.now()): number {
  if (p.id === "demo-10min") return DEMO_DURATION_SECS;
  const secs = Math.floor((new Date(p.expiresAt).getTime() - nowMs) / 1000);
  return Math.max(secs, 300); // on-chain minimum is 300s
}
