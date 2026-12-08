"use client";

import { useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import type { PmAmmClient } from "@pm-amm/sdk";
import {
  fmtPct,
  fmtUsdc,
  quoteBuy,
  quoteSell,
  tokenBalance,
  MarketView,
} from "@/lib/pm";
import { SOLSCAN_TX, USDC_MINT } from "@/lib/constants";

// ---------------------------------------------------------------------------
// Market detail panels. Every button maps to exactly one pm-AMM instruction
// (see README.md for the mapping). Amounts in the UI are human mUSDC;
// swap() itself takes raw 6-decimal micro-units — the conversion happens in
// quoteBuy / quoteSell.
// ---------------------------------------------------------------------------

function TxNote({ sig, err }: { sig: string; err: string }) {
  if (err)
    return (
      <p className="mt-2 break-words text-sm text-rose-400">Failed: {err}</p>
    );
  if (!sig) return null;
  return (
    <p className="mt-2 text-sm text-emerald-400">
      Confirmed —{" "}
      <a
        href={SOLSCAN_TX(sig)}
        target="_blank"
        rel="noreferrer"
        className="underline"
      >
        view on Solscan ↗
      </a>
    </p>
  );
}

export function usePosition(
  client: PmAmmClient | null,
  market: MarketView,
  address: PublicKey | null,
  tick: number,
) {
  const [yes, setYes] = useState(0);
  const [no, setNo] = useState(0);
  const [musdc, setMusdc] = useState(0);
  useEffect(() => {
    if (!client || !address) {
      setYes(0);
      setNo(0);
      setMusdc(0);
      return;
    }
    let live = true;
    (async () => {
      const [y, n, u] = await Promise.all([
        tokenBalance(client.connection, client.yesMint(market.pda), address),
        tokenBalance(client.connection, client.noMint(market.pda), address),
        tokenBalance(client.connection, USDC_MINT, address),
      ]);
      if (live) {
        setYes(y);
        setNo(n);
        setMusdc(u);
      }
    })();
    return () => {
      live = false;
    };
  }, [client, market.pda, address, tick]);
  return { yes, no, musdc };
}

export function TradePanel({
  client,
  market,
  address,
  onDone,
}: {
  client: PmAmmClient | null;
  market: MarketView;
  address: PublicKey | null;
  onDone: () => void;
}) {
  const [tick, setTick] = useState(0);
  const { yes, no, musdc } = usePosition(client, market, address, tick);
  const [side, setSide] = useState<"yes" | "no">("yes");
  const [amount, setAmount] = useState("10");
  const [mode, setMode] = useState<"buy" | "sell">("buy");
  const [busy, setBusy] = useState(false);
  const [sig, setSig] = useState("");
  const [err, setErr] = useState("");

  const amt = Number(amount) || 0;
  const quote =
    amt > 0 && !market.resolved
      ? mode === "buy"
        ? quoteBuy(market, side, amt)
        : quoteSell(market, side, amt)
      : null;

  const submit = async () => {
    if (!client || !address || !quote || amt <= 0) return;
    setBusy(true);
    setSig("");
    setErr("");
    try {
      let s: string;
      if (mode === "buy") {
        s = await client.send.swap(
          market.pda,
          side === "yes" ? "usdcToYes" : "usdcToNo",
          quote.amountInMicro,
          quote.minOutMicro,
        );
      } else {
        s = await client.send.swap(
          market.pda,
          side === "yes" ? "yesToUsdc" : "noToUsdc",
          quote.amountInMicro,
          quote.minOutMicro,
        );
      }
      setSig(s);
      setTick((t) => t + 1);
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message.split("\n")[0] : String(e));
    } finally {
      setBusy(false);
    }
  };

  const disabled = !client || !address || market.resolved || amt <= 0 || busy;
  const held = side === "yes" ? yes : no;

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
      <h2 className="text-lg font-semibold text-zinc-50">Trade</h2>
      <p className="mt-1 text-sm text-zinc-400">
        YES {fmtPct(market.price)} · NO {fmtPct(1 - market.price)} · 2% fee on
        the USDC leg (YES↔NO swaps are free). Price is the pm-AMM curve, not
        an order book.
      </p>

      <div className="mt-4 flex gap-2">
        <button
          onClick={() => setMode("buy")}
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${
            mode === "buy"
              ? "bg-zinc-100 text-black"
              : "bg-zinc-800 text-zinc-300"
          }`}
        >
          Buy
        </button>
        <button
          onClick={() => setMode("sell")}
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${
            mode === "sell"
              ? "bg-zinc-100 text-black"
              : "bg-zinc-800 text-zinc-300"
          }`}
        >
          Sell
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          onClick={() => setSide("yes")}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${
            side === "yes"
              ? "bg-emerald-500 text-black"
              : "bg-zinc-800 text-zinc-300"
          }`}
        >
          YES
        </button>
        <button
          onClick={() => setSide("no")}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${
            side === "no" ? "bg-rose-500 text-black" : "bg-zinc-800 text-zinc-300"
          }`}
        >
          NO
        </button>
      </div>

      <label className="mt-4 block text-sm text-zinc-400">
        {mode === "buy" ? "Pay (mUSDC)" : `Sell (${side.toUpperCase()} tokens)`}
        <input
          type="number"
          min="0"
          step="1"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
        />
      </label>
      <p className="mt-1 text-xs text-zinc-500">
        Balance: {fmtUsdc(musdc)} mUSDC · {fmtUsdc(yes)} YES · {fmtUsdc(no)} NO
        {mode === "sell" && ` · you hold ${fmtUsdc(held)} ${side.toUpperCase()}`}
      </p>
      {quote && (
        <p className="mt-2 text-sm text-zinc-300">
          You&apos;ll receive ≈ {fmtUsdc(quote.expectedOut)}{" "}
          {mode === "buy" ? side.toUpperCase() : "mUSDC"} (min{" "}
          {fmtUsdc(quote.minOutMicro / 1e6)} after slippage guard)
        </p>
      )}

      <button
        onClick={submit}
        disabled={disabled}
        className="mt-4 w-full rounded-lg bg-emerald-500 px-4 py-2.5 font-semibold text-black hover:bg-emerald-400 disabled:opacity-40"
      >
        {!address
          ? "Connect a wallet or use the burner to trade"
          : market.resolved
            ? "Market resolved — trading closed"
            : busy
              ? "Confirm in your wallet…"
              : mode === "buy"
                ? `Buy ${side.toUpperCase()} with ${amt} mUSDC`
                : `Sell ${amt} ${side.toUpperCase()}`}
      </button>
      <TxNote sig={sig} err={err} />
    </div>
  );
}

export function LpPanel({
  client,
  market,
  address,
  onDone,
}: {
  client: PmAmmClient | null;
  market: MarketView;
  address: PublicKey | null;
  onDone: () => void;
}) {
  const [amount, setAmount] = useState("25");
  const [busy, setBusy] = useState(false);
  const [sig, setSig] = useState("");
  const [err, setErr] = useState("");

  const run = async (fn: () => Promise<string>) => {
    if (!client || !address) return;
    setBusy(true);
    setSig("");
    setErr("");
    try {
      setSig(await fn());
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message.split("\n")[0] : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
      <h2 className="text-lg font-semibold text-zinc-50">Provide liquidity</h2>
      <p className="mt-1 text-sm text-zinc-400">
        LPs earn from the pm-AMM&apos;s time-decaying liquidity (dC_t): as
        expiry approaches, YES+NO tokens accrue to LPs and can be claimed or
        redeemed 1 YES + 1 NO = 1 mUSDC.
      </p>
      <label className="mt-4 block text-sm text-zinc-400">
        Deposit (mUSDC)
        <input
          type="number"
          min="0"
          step="1"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
        />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          onClick={() =>
            run(() =>
              client!.send.depositLiquidity(market.pda, Number(amount) || 0),
            )
          }
          disabled={!client || !address || busy || market.resolved}
          className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-semibold text-black hover:bg-white disabled:opacity-40"
        >
          Deposit liquidity
        </button>
        <button
          onClick={() => run(() => client!.send.claimLpResiduals(market.pda))}
          disabled={!client || !address || busy}
          className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
        >
          Claim LP residuals
        </button>
      </div>
      <TxNote sig={sig} err={err} />
    </div>
  );
}

export function ResolvePanel({
  client,
  market,
  address,
  onDone,
}: {
  client: PmAmmClient | null;
  market: MarketView;
  address: PublicKey | null;
  onDone: () => void;
}) {
  const [tick, setTick] = useState(0);
  const { yes, no } = usePosition(client, market, address, tick);
  const [busy, setBusy] = useState(false);
  const [sig, setSig] = useState("");
  const [err, setErr] = useState("");

  const isAuthority =
    !!address && market.authority.toBase58() === address.toBase58();
  const winningBalance =
    market.winningSide === 1 ? yes : market.winningSide === 2 ? no : 0;

  const run = async (fn: () => Promise<string>) => {
    if (!client || !address) return;
    setBusy(true);
    setSig("");
    setErr("");
    try {
      setSig(await fn());
      setTick((t) => t + 1);
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message.split("\n")[0] : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
      <h2 className="text-lg font-semibold text-zinc-50">
        Resolve &amp; claim
      </h2>
      {!market.resolved ? (
        <>
          <p className="mt-1 text-sm text-zinc-400">
            Resolution is manual in this build: the market creator (authority)
            picks the winner after expiry, against the public verification
            source shown on this page. No oracle — see README.
          </p>
          {isAuthority ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={() =>
                  run(() => client!.send.resolveMarket(market.pda, "yes"))
                }
                disabled={!client || busy || !market.isExpired}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-40"
              >
                Resolve YES won
              </button>
              <button
                onClick={() =>
                  run(() => client!.send.resolveMarket(market.pda, "no"))
                }
                disabled={!client || busy || !market.isExpired}
                className="rounded-lg bg-rose-500 px-4 py-2 text-sm font-semibold text-black hover:bg-rose-400 disabled:opacity-40"
              >
                Resolve NO won
              </button>
            </div>
          ) : (
            <p className="mt-3 text-sm text-zinc-400">
              Only the market creator can resolve.{" "}
              {market.isExpired
                ? "This market has ended — the creator can resolve it now."
                : "It can be resolved once it ends."}
            </p>
          )}
          {!market.isExpired && isAuthority && (
            <p className="mt-2 text-xs text-amber-300/80">
              Resolve unlocks at expiry (on-chain rule).
            </p>
          )}
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-zinc-300">
            {market.winningSide === 1 ? "YES" : "NO"} won. Winners claim 1
            mUSDC per winning token. You hold {fmtUsdc(winningBalance)}{" "}
            winning tokens.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => run(() => client!.send.claimWinnings(market.pda))}
              disabled={!client || !address || busy || winningBalance <= 0}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-40"
            >
              Claim winnings ({fmtUsdc(winningBalance)} mUSDC)
            </button>
            <button
              onClick={() => {
                const pair = Math.floor(Math.min(yes, no) * 1e6);
                return run(() => client!.send.redeemPair(market.pda, pair));
              }}
              disabled={
                !client || !address || busy || Math.min(yes, no) <= 0
              }
              className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
              title="Burn 1 YES + 1 NO for 1 mUSDC — works any time, resolved or not"
            >
              Redeem {fmtUsdc(Math.min(yes, no))} YES+NO pairs
            </button>
          </div>
        </>
      )}
      <TxNote sig={sig} err={err} />
    </div>
  );
}
