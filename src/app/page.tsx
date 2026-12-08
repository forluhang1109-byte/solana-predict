"use client";

import { useCallback, useEffect, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { MarketCard } from "@/components/market-card";
import {
  getMyMarkets,
  getReadOnlyClient,
  toMarketView,
  MarketView,
} from "@/lib/pm";

type Tab = "active" | "resolved" | "mine";

export default function Home() {
  const { connection } = useConnection();
  const [markets, setMarkets] = useState<MarketView[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<Tab>("active");
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    try {
      const client = getReadOnlyClient(connection);
      // 443 = current Market account size; skips old-layout accounts.
      const all = await client.fetchAllMarkets(443);
      // One bad market must not kill the whole list: some legacy markets
      // on the program carry u64 marketIds above 2^53, and toMarketView
      // calls .toNumber() on them. Skip what doesn't parse.
      const views = all
        .flatMap(({ publicKey, account }) => {
          try {
            return [toMarketView(publicKey, account)];
          } catch {
            return [];
          }
        })
        .sort((a, b) => a.endTs - b.endTs);
      setMarkets(views);
      setErr("");
    } catch (e) {
      setErr(e instanceof Error ? e.message.split("\n")[0] : String(e));
    } finally {
      setLoading(false);
    }
  }, [connection]);

  useEffect(() => {
    load();
    const t = setInterval(() => setTick((x) => x + 1), 15_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (tick > 0) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  const mine = new Set(getMyMarkets());
  const shown = markets.filter((m) =>
    tab === "active"
      ? !m.resolved && !m.isExpired
      : tab === "resolved"
        ? m.resolved
        : mine.has(m.pda.toBase58()),
  );
  // Expired-but-unresolved markets get their own row under Active's tail.
  const awaiting =
    tab === "active"
      ? markets.filter((m) => !m.resolved && m.isExpired)
      : [];

  return (
    <div>
      {/* Story: why this exists, who it is for, why Solana. */}
      <section className="rounded-2xl border border-zinc-800 bg-gradient-to-br from-violet-500/10 via-zinc-900/60 to-emerald-500/10 p-6">
        <h1 className="text-2xl font-bold leading-tight text-zinc-50 sm:text-3xl">
          Bet on what happens next in crypto — and get paid in seconds.
        </h1>
        <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-zinc-300">
          Crypto moves on events: a price level, an ETF flow print, a network
          outage. Today that view lives in group chats and on centralized
          books. <strong className="text-zinc-100">Solana Predict</strong>{" "}
          turns it into a tradeable YES/NO market on Solana: anyone can create
          a market, anyone can take the other side, winners claim 1 mUSDC per
          winning token.
        </p>
        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-xl bg-zinc-900/70 p-3">
            <p className="font-semibold text-zinc-100">Why Solana</p>
            <p className="mt-1 text-zinc-400">
              Sub-second finality and ~$0.00025 fees make micro-bets viable —
              a 5 mUSDC trade costs more in fees on most chains than the bet
              itself.
            </p>
          </div>
          <div className="rounded-xl bg-zinc-900/70 p-3">
            <p className="font-semibold text-zinc-100">Why pm-AMM</p>
            <p className="mt-1 text-zinc-400">
              The Paradigm pm-AMM prices YES/NO with time-decaying liquidity:
              fair prices from minute one, and LPs earn as expiry approaches
              instead of bleeding to arbitrage.
            </p>
          </div>
          <div className="rounded-xl bg-zinc-900/70 p-3">
            <p className="font-semibold text-zinc-100">Who it&apos;s for</p>
            <p className="mt-1 text-zinc-400">
              Solana traders hedging an event, communities betting on their own
              ecosystem, and anyone who wants a price on “will it happen?”
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/create"
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-black hover:bg-emerald-400"
          >
            Create a market →
          </Link>
          <a
            href="#markets"
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-200 hover:bg-zinc-800"
          >
            Browse markets ↓
          </a>
        </div>
        <p className="mt-4 text-xs text-zinc-500">
          Devnet demo: everything is play money (mUSDC). No wallet? Hit “Try
          without a wallet” above — a throwaway burner is funded from the
          faucet in one tap. Judges: the 10-minute DEMO market walks the full
          loop (trade → resolve → claim) in ~11 minutes.
        </p>
      </section>

      {/* Market list */}
      <section id="markets" className="mt-8">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["active", "Active"],
              ["resolved", "Resolved"],
              ["mine", "My markets"],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${
                tab === t
                  ? "bg-zinc-100 text-black"
                  : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
              }`}
            >
              {label}
            </button>
          ))}
          <button
            onClick={() => {
              setLoading(true);
              load();
            }}
            className="ml-auto rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="mt-6 text-sm text-zinc-400">Loading markets…</p>
        ) : err ? (
          <p className="mt-6 text-sm text-rose-400">
            Couldn&apos;t load markets: {err}
          </p>
        ) : shown.length === 0 && awaiting.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-zinc-700 p-8 text-center">
            <p className="text-zinc-300">No markets here yet.</p>
            <Link
              href="/create"
              className="mt-2 inline-block text-sm font-medium text-emerald-400 underline"
            >
              Create the first one →
            </Link>
          </div>
        ) : (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {shown.map((m) => (
                <MarketCard key={m.pda.toBase58()} m={m} />
              ))}
            </div>
            {awaiting.length > 0 && (
              <>
                <h2 className="mt-8 text-sm font-semibold uppercase tracking-wide text-amber-300">
                  Ended — awaiting resolution
                </h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {awaiting.map((m) => (
                    <MarketCard key={m.pda.toBase58()} m={m} />
                  ))}
                </div>
              </>
            )}
          </>
        )}
        <p className="mt-6 text-xs text-zinc-500">
          Devnet also hosts old test markets from the pm-AMM team; this list
          shows every current-layout market on the program. Prices refresh
          every 15 seconds.
        </p>
      </section>
    </div>
  );
}
