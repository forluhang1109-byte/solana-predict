"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Keypair, PublicKey } from "@solana/web3.js";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { AnchorProvider } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { Droplets, Flame, RefreshCw, Wallet } from "lucide-react";
import {
  burnerClient,
  claimFaucet,
  createBurner,
  forgetBurner,
  loadBurner,
  solBalance,
  tokenBalance,
} from "@/lib/pm";
import { PROGRAM_ID, USDC_MINT } from "@/lib/constants";

export interface SignerState {
  /** The key that signs transactions: wallet-adapter pubkey or burner. */
  address: PublicKey | null;
  isBurner: boolean;
  burner: Keypair | null;
}

export function useSigner(): SignerState & {
  enableBurner: () => void;
  disableBurner: () => void;
} {
  const { publicKey } = useWallet();
  const [burner, setBurner] = useState<Keypair | null>(null);

  useEffect(() => {
    const load = () => setBurner(loadBurner());
    load();
    // Same-tab sync: WalletBar and pages each run this hook; a custom
    // event keeps them in step when the burner is created/forgotten.
    window.addEventListener("burner-changed", load);
    return () => window.removeEventListener("burner-changed", load);
  }, []);

  const enableBurner = useCallback(() => {
    setBurner(createBurner());
    window.dispatchEvent(new Event("burner-changed"));
  }, []);
  const disableBurner = useCallback(() => {
    forgetBurner();
    setBurner(null);
    window.dispatchEvent(new Event("burner-changed"));
  }, []);

  if (burner) {
    return {
      address: burner.publicKey,
      isBurner: true,
      burner,
      enableBurner,
      disableBurner,
    };
  }
  return {
    address: publicKey,
    isBurner: false,
    burner: null,
    enableBurner,
    disableBurner,
  };
}

/** Signing client for the active signer: burner keypair if one is enabled,
 *  otherwise the connected wallet-adapter wallet. Null when neither. */
export function useSigningClient(): PmAmmClient | null {
  const { connection } = useConnection();
  const wallet = useWallet();
  const { burner } = useSigner();
  return useMemo(() => {
    if (burner) return burnerClient(connection, burner);
    if (!wallet.publicKey) return null;
    const provider = new AnchorProvider(connection, wallet as never, {
      commitment: "confirmed",
    });
    return PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
  }, [connection, wallet, burner]);
}

/**
 * Top bar: wallet connect (Phantom / Solflare, devnet) or one-tap burner,
 * mUSDC faucet, and balances. The faucet is the hosted pm-amm faucet:
 * 1,000 mUSDC per claim, no secret needed.
 */
export function WalletBar() {
  const { connection } = useConnection();
  const { address, isBurner, enableBurner, disableBurner } = useSigner();
  const [musdc, setMusdc] = useState<number | null>(null);
  const [sol, setSol] = useState<number | null>(null);
  const [faucetBusy, setFaucetBusy] = useState(false);
  const [faucetMsg, setFaucetMsg] = useState("");

  const refresh = useCallback(async () => {
    if (!address) {
      setMusdc(null);
      setSol(null);
      return;
    }
    setMusdc(await tokenBalance(connection, USDC_MINT, address));
    setSol(await solBalance(connection, address));
  }, [connection, address]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 20_000);
    return () => clearInterval(t);
  }, [refresh]);

  const onFaucet = async () => {
    if (!address) return;
    setFaucetBusy(true);
    setFaucetMsg("");
    const r = await claimFaucet(address, "player");
    if (r.ok) {
      let msg = `+${r.amount ?? 1000} mUSDC${r.sol ? ` + ${r.sol} SOL` : ""} — check Solscan for the tx.`;
      // The pm-amm faucet's SOL drip is dry (reserve protection: it returns
      // sol: 0, solSkipped: "reserve"). A wallet with no SOL cannot pay
      // transaction fees at all, so say so plainly and point at the
      // official Solana faucet instead of leaving a silent failure.
      if ((r.sol ?? 0) === 0 && (sol ?? 0) < 0.05) {
        msg +=
          " No SOL from this faucet — its SOL drip is dry right now. Get free devnet SOL at faucet.solana.com (needs GitHub login): paste your wallet address there, then come back and trade.";
      }
      setFaucetMsg(msg);
      setTimeout(refresh, 1500);
    } else if (r.retryAfterSecs) {
      setFaucetMsg(`Faucet cooling down — retry in ~${Math.ceil(r.retryAfterSecs / 60)} min.`);
    } else {
      setFaucetMsg(`Faucet failed: ${r.error}`);
    }
    setFaucetBusy(false);
  };

  return (
    <div className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-sm text-zinc-300">
          <Wallet className="h-4 w-4 text-emerald-400" />
          {address ? (
            <span className="font-mono">
              {address.toBase58().slice(0, 4)}…{address.toBase58().slice(-4)}
              {isBurner && (
                <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300">
                  burner — devnet only
                </span>
              )}
            </span>
          ) : (
            <span>Not connected</span>
          )}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {address && (
            <>
              <span className="rounded-lg bg-zinc-800 px-3 py-1.5 text-sm font-medium text-zinc-100">
                {musdc === null ? "…" : `${musdc.toLocaleString()} mUSDC`}
              </span>
              <span className="rounded-lg bg-zinc-800 px-3 py-1.5 text-sm font-medium text-zinc-100">
                {sol === null ? "…" : `${sol.toFixed(3)} SOL`}
              </span>
              <button
                onClick={refresh}
                className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 hover:bg-zinc-800"
                title="Refresh balances"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
              <button
                onClick={onFaucet}
                disabled={faucetBusy}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
              >
                <Droplets className="h-4 w-4" />
                {faucetBusy ? "Claiming…" : "Get 1,000 mUSDC"}
              </button>
            </>
          )}
          {isBurner ? (
            <button
              onClick={disableBurner}
              className="flex items-center gap-1.5 rounded-lg border border-amber-500/50 px-3 py-1.5 text-sm text-amber-300 hover:bg-amber-500/10"
              title="Delete the burner keypair from this browser"
            >
              <Flame className="h-4 w-4" /> Forget burner
            </button>
          ) : (
            <button
              onClick={enableBurner}
              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-800"
              title="No wallet? Create a throwaway devnet wallet in this browser, funded from the faucet."
            >
              Try without a wallet
            </button>
          )}
          <WalletMultiButton />
        </div>
      </div>
      {faucetMsg && (
        <p className="mt-2 text-sm text-zinc-400">{faucetMsg}</p>
      )}
      {isBurner && (
        <p className="mt-2 text-xs text-amber-300/80">
          Burner wallet lives only in this browser (localStorage). It holds
          worthless devnet tokens only — never use it anywhere else, and hit
          “Forget burner” when you are done.
        </p>
      )}
    </div>
  );
}
