"use client";

import Link from "next/link";
import { fmtCountdown, fmtPct, fmtTime, MarketView } from "@/lib/pm";

function PriceBar({ price }: { price: number }) {
  return (
    <div className="mt-3">
      <div className="flex justify-between text-xs font-medium">
        <span className="text-emerald-400">YES {fmtPct(price)}</span>
        <span className="text-rose-400">NO {fmtPct(1 - price)}</span>
      </div>
      <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-zinc-800">
        <div
          className="bg-emerald-500"
          style={{ width: `${Math.round(price * 100)}%` }}
        />
        <div
          className="bg-rose-500"
          style={{ width: `${Math.round((1 - price) * 100)}%` }}
        />
      </div>
    </div>
  );
}

export function MarketCard({ m }: { m: MarketView }) {
  const status = m.resolved
    ? m.winningSide === 1
      ? { label: "YES won", cls: "bg-emerald-500/15 text-emerald-300" }
      : { label: "NO won", cls: "bg-rose-500/15 text-rose-300" }
    : m.isExpired
      ? { label: "Ended — awaiting resolution", cls: "bg-amber-500/15 text-amber-300" }
      : { label: `Ends in ${fmtCountdown(m.endsInSecs)}`, cls: "bg-zinc-800 text-zinc-300" };

  return (
    <Link
      href={`/market/${m.marketId}`}
      className="block rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 transition hover:border-zinc-600 hover:bg-zinc-900"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-semibold leading-snug text-zinc-50">
          {m.name}
        </h3>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${status.cls}`}
        >
          {status.label}
        </span>
      </div>
      <PriceBar price={m.price} />
      <div className="mt-3 flex items-center justify-between text-xs text-zinc-500">
        <span>Ends {fmtTime(m.endTs)}</span>
        <span className="font-mono">#{m.marketId}</span>
      </div>
    </Link>
  );
}
