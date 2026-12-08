"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useConnection } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { SOLSCAN_ACCOUNT } from "@/lib/constants";
import { getMarketMeta, getReadOnlyClient, toMarketView, MarketView } from "@/lib/pm";
import { fmtCountdown, fmtPct, fmtTime } from "@/lib/pm";
import { LpPanel, ResolvePanel, TradePanel } from "@/components/market-panels";
import { useSigner, useSigningClient } from "@/components/wallet-bar";

export default function MarketPage() {
  const params = useParams();
  const marketId = Number(params.id);
  const { connection } = useConnection();
  const signingClient = useSigningClient();
  const { address } = useSigner();
  const [market, setMarket] = useState<MarketView | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    if (!Number.isFinite(marketId)) {
      setErr("Bad market id.");
      setLoading(false);
      return;
    }
    try {
      const client = getReadOnlyClient(connection);
      const pda = client.marketPda(marketId);
      const m = await client.fetchMarket(pda);
      if (!m) {
        setErr(`No market #${marketId} on devnet (yet).`);
      } else {
        setMarket(toMarketView(pda, m));
        setErr("");
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message.split("\n")[0] : String(e));
    } finally {
      setLoading(false);
    }
  }, [connection, marketId]);

  useEffect(() => {
    load();
    const t = setInterval(() => setTick((x) => x + 1), 15_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (tick > 0) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  const meta = market ? getMarketMeta(market.pda.toBase58()) : null;

  if (loading)
    return <p className="text-sm text-zinc-400">Loading market…</p>;
  if (err || !market)
    return (
      <div>
        <p className="text-sm text-rose-400">{err || "Market not found."}</p>
        <Link href="/" className="mt-2 inline-block text-sm text-emerald-400 underline">
          ← Back to markets
        </Link>
      </div>
    );

  return (
    <div>
      <Link href="/" className="text-sm text-zinc-400 hover:text-zinc-200">
        ← All markets
      </Link>

      <div className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="max-w-2xl text-2xl font-bold leading-tight text-zinc-50">
            {meta?.question ?? market.name}
          </h1>
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
              market.resolved
                ? "bg-emerald-500/15 text-emerald-300"
                : market.isExpired
                  ? "bg-amber-500/15 text-amber-300"
                  : "bg-zinc-800 text-zinc-300"
            }`}
          >
            {market.resolved
              ? market.winningSide === 1
                ? "YES won"
                : "NO won"
              : market.isExpired
                ? "Ended — awaiting resolution"
                : `Ends in ${fmtCountdown(market.endsInSecs)}`}
          </span>
        </div>

        <div className="mt-4 flex gap-6">
          <div>
            <p className="text-3xl font-bold text-emerald-400">
              {fmtPct(market.price)}
            </p>
            <p className="text-xs text-zinc-500">YES price</p>
          </div>
          <div>
            <p className="text-3xl font-bold text-rose-400">
              {fmtPct(1 - market.price)}
            </p>
            <p className="text-xs text-zinc-500">NO price</p>
          </div>
          <div>
            <p className="text-3xl font-bold text-zinc-100">
              {fmtTime(market.endTs)}
            </p>
            <p className="text-xs text-zinc-500">Ends</p>
          </div>
        </div>
        <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-zinc-800">
          <div
            className="bg-emerald-500"
            style={{ width: `${Math.round(market.price * 100)}%` }}
          />
          <div
            className="bg-rose-500"
            style={{ width: `${Math.round((1 - market.price) * 100)}%` }}
          />
        </div>

        <div className="mt-5 rounded-xl bg-zinc-950/70 p-4 text-sm leading-relaxed">
          <p className="font-semibold text-zinc-200">How this resolves</p>
          <p className="mt-1 text-zinc-400">
            {meta?.verify ??
              "The market creator resolves this by hand after expiry. No verification source was recorded for this market — check with the creator before trading size."}
          </p>
          {meta?.verifyUrl && (
            <a
              href={meta.verifyUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-block text-emerald-400 underline"
            >
              Verification source ↗
            </a>
          )}
          <p className="mt-3 text-xs text-zinc-500">
            Market #{market.marketId} · authority{" "}
            <a
              href={SOLSCAN_ACCOUNT(market.authority.toBase58())}
              target="_blank"
              rel="noreferrer"
              className="font-mono underline"
            >
              {market.authority.toBase58().slice(0, 8)}…
            </a>{" "}
            · account{" "}
            <a
              href={SOLSCAN_ACCOUNT(market.pda.toBase58())}
              target="_blank"
              rel="noreferrer"
              className="font-mono underline"
            >
              {market.pda.toBase58().slice(0, 8)}…
            </a>
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <TradePanel
          client={signingClient}
          market={market}
          address={address}
          onDone={load}
        />
        <div className="grid gap-4">
          <LpPanel
            client={signingClient}
            market={market}
            address={address}
            onDone={load}
          />
          <ResolvePanel
            client={signingClient}
            market={market}
            address={address}
            onDone={load}
          />
        </div>
      </div>
    </div>
  );
}
