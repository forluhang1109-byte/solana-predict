import { useMemo } from "react";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { AnchorProvider, Wallet } from "@anchor-lang/core";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PmAmmClient } from "@pm-amm/sdk";
import {
  capitalPhi,
  i80f48ToNumber,
  phi,
  priceFromReserves,
  estimateSwapOutput,
} from "@pm-amm/sdk/math";
import { FAUCET_URL, PROGRAM_ID, USDC_DECIMALS, USDC_MINT } from "./constants";

// ---------------------------------------------------------------------------
// pm-AMM client glue. All on-chain calls go through @pm-amm/sdk; this file
// only adapts wallets, decodes accounts, and prices markets the way the
// quickstart does (examples/quickstart-devnet/index.cjs in pm-amm).
// ---------------------------------------------------------------------------

export function getReadOnlyClient(connection: Connection): PmAmmClient {
  return PmAmmClient.readOnly(connection, PROGRAM_ID, USDC_MINT);
}

/** Signing client from a wallet-adapter wallet. Null until connected. */
export function useWalletClient(): PmAmmClient | null {
  const { connection } = useConnection();
  const wallet = useWallet();
  return useMemo(() => {
    if (!wallet.publicKey) return null;
    const provider = new AnchorProvider(connection, wallet as never, {
      commitment: "confirmed",
    });
    return PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
  }, [connection, wallet]);
}

/** Signing client from a burner keypair (in-browser, devnet only). */
export function burnerClient(
  connection: Connection,
  keypair: Keypair,
): PmAmmClient {
  const provider = new AnchorProvider(connection, new Wallet(keypair), {
    commitment: "confirmed",
  });
  return PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
}

// --- Market decoding -------------------------------------------------------

export interface MarketView {
  pda: PublicKey;
  marketId: number;
  name: string;
  authority: PublicKey;
  endTs: number; // unix seconds
  startTs: number;
  resolved: boolean;
  /** 0 = unresolved, 1 = YES won, 2 = NO won (reference app convention). */
  winningSide: number;
  lZero: number;
  reserveYes: number;
  reserveNo: number;
  /** Last on-chain accrual timestamp (unix seconds). Reserves stored on-chain
   *  are stale until the next accrual; see accruedReserves(). */
  lastAccrualTs: number;
  initialPriceBps: number;
  price: number; // current YES price, 0..1
  endsInSecs: number;
  isExpired: boolean;
}

export function decodeMarketName(name: number[]): string {
  return Buffer.from(name)
    .toString("utf8")
    .replace(/\0+$/g, "")
    .trim();
}

export function toMarketView(
  pda: PublicKey,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  m: any,
): MarketView {
  const now = Math.floor(Date.now() / 1000);
  const endTs = m.endTs.toNumber();
  const lZero = i80f48ToNumber(m.lZero);
  const x = i80f48ToNumber(m.reserveYes);
  const y = i80f48ToNumber(m.reserveNo);
  const lastAccrualTs = m.lastAccrualTs.toNumber();
  const lEff = lZero * Math.sqrt(Math.max(endTs - now, 1));
  // Displayed price uses ACCRUED reserves (see accruedReserves): the stored
  // reserves are pre-accrual, and priceFromReserves on stale reserves drifts
  // as time passes since the last accrual (53.47% stale vs 53.09% accrued
  // on the quickstart market, 2026-12-08).
  const acc = accruedReservesRaw(x, y, lZero, endTs, lastAccrualTs, now);
  const price = m.resolved
    ? m.winningSide === 1
      ? 1
      : m.winningSide === 2
        ? 0
        : 0.5
    : priceFromReserves(acc.x, acc.y, lEff);
  return {
    pda,
    marketId: m.marketId.toNumber(),
    name: decodeMarketName(m.name),
    authority: m.authority as PublicKey,
    endTs,
    startTs: m.startTs.toNumber(),
    resolved: m.resolved as boolean,
    winningSide: m.winningSide as number,
    lZero,
    reserveYes: x,
    reserveNo: y,
    lastAccrualTs,
    initialPriceBps: m.initialPriceBps as number,
    price,
    endsInSecs: endTs - now,
    isExpired: now >= endTs,
  };
}

// --- Accrual-aware quoting --------------------------------------------------
// Every on-chain swap runs accrue_first BEFORE pricing: while time passes,
// L_eff = L0*sqrt(T-t) shrinks and reserves scale down linearly with L_eff
// at constant price (accrual.rs: "reserves scale linearly with L_eff").
// Quoting on the stored (stale) reserves overstates the output — on the
// quickstart market the stale quote ran ~13% high ~6 min after creation and
// two swaps failed with SlippageExceeded (6007). The SDK's
// estimateSwapOutput only implements the two USDC->token branches, so sells
// use the on-chain Yes/No->Usdc branches from pm_math::compute_swap_output
// (verified against the program source and by a live sell, 2026-12-08).

export interface AccruedState {
  x: number;
  y: number;
  lEff: number;
}

/** Reserves after replaying accrual to `now`, at constant price. */
export function accruedReservesRaw(
  reserveYes: number,
  reserveNo: number,
  lZero: number,
  endTs: number,
  lastAccrualTs: number,
  now: number = Math.floor(Date.now() / 1000),
): AccruedState {
  const lEff = lZero * Math.sqrt(Math.max(endTs - now, 1));
  const lEffOld =
    lZero * Math.sqrt(Math.max(endTs - lastAccrualTs, 1));
  const scale = lEffOld > 0 ? lEff / lEffOld : 1;
  return { x: reserveYes * scale, y: reserveNo * scale, lEff };
}

export function accruedReserves(m: MarketView, now?: number): AccruedState {
  return accruedReservesRaw(
    m.reserveYes,
    m.reserveNo,
    m.lZero,
    m.endTs,
    m.lastAccrualTs,
    now,
  );
}

/** Reserves (x, y) on the pm-AMM curve at z = u: x = L(u*Phi(u)+phi(u)-u),
 *  y = L(u*Phi(u)+phi(u)). Mirror of pm_math::xy_from_u. */
function xyFromU(u: number, lEff: number): { x: number; y: number } {
  const v = u * capitalPhi(u) + phi(u);
  return { x: lEff * (v - u), y: lEff * v };
}

/** Gross USDC out for selling YES/NO tokens (before the 2% fee).
 *  On-chain (pm_math.rs): Yes->Usdc moves z down by delta/L_eff and pays
 *  y - y_new; No->Usdc moves z up by delta/L_eff and pays x - x_new.
 *  z is clamped to +-5.9 on-chain (Z_CLAMP_LO/HI). */
export function sellOutputGross(
  x: number,
  y: number,
  lEff: number,
  amountIn: number,
  side: "yes" | "no",
): number {
  if (lEff <= 0 || amountIn <= 0) return 0;
  const z = (y - x) / lEff;
  const zNew =
    side === "yes"
      ? Math.max(-5.9, Math.min(5.9, z - amountIn / lEff))
      : Math.max(-5.9, Math.min(5.9, z + amountIn / lEff));
  const { x: xNew, y: yNew } = xyFromU(zNew, lEff);
  return Math.max(0, side === "yes" ? y - yNew : x - xNew);
}

/** Quote a USDC -> YES/NO buy. Fee-aware: 2% comes off the USDC leg, and
 *  estimateSwapOutput is fee-unaware, so quote on 98% of the input and
 *  accept 1% slippage on top (quickstart pattern). Quoted on ACCRUED
 *  reserves — see accruedReserves(). */
export function quoteBuy(
  m: MarketView,
  side: "yes" | "no",
  amountUsdc: number,
): { amountInMicro: number; minOutMicro: number; expectedOut: number } {
  const amountInMicro = Math.round(amountUsdc * 10 ** USDC_DECIMALS);
  const { x, y, lEff } = accruedReserves(m);
  const { output } = estimateSwapOutput(
    x,
    y,
    lEff,
    amountInMicro * 0.98,
    side,
  );
  return {
    amountInMicro,
    minOutMicro: Math.floor(output * 0.99),
    expectedOut: output / 10 ** USDC_DECIMALS,
  };
}

/** Quote a YES/NO -> USDC sell. Sells also pay the 2% fee (off the curve
 *  output on the USDC leg). The gross output uses the on-chain Yes/No->Usdc
 *  branch (sellOutputGross), NOT estimateSwapOutput — that helper only
 *  implements the USDC->token branches, and using it for sells overstated
 *  the payout ~4x (a live 1-YES sell failed SlippageExceeded even at 50%
 *  of the old quote; the corrected quote predicts ~0.531 mUSDC for 1 YES
 *  at 53.1%, verified live 2026-12-08). minOut = gross x 0.97 (2% fee +
 *  1% slippage). NOTE: when the swapper is the market creator they keep
 *  the creator half of the fee, so their net is ~1% better than this. */
export function quoteSell(
  m: MarketView,
  side: "yes" | "no",
  amountTokens: number,
): { amountInMicro: number; minOutMicro: number; expectedOut: number } {
  const amountInMicro = Math.round(amountTokens * 10 ** USDC_DECIMALS);
  const { x, y, lEff } = accruedReserves(m);
  const gross = sellOutputGross(x, y, lEff, amountInMicro, side);
  return {
    amountInMicro,
    minOutMicro: Math.floor(gross * 0.97),
    expectedOut: (gross * 0.98) / 10 ** USDC_DECIMALS,
  };
}

// --- Balances ---------------------------------------------------------------

export async function tokenBalance(
  connection: Connection,
  mint: PublicKey,
  owner: PublicKey,
): Promise<number> {
  const ata = getAssociatedTokenAddressSync(mint, owner);
  try {
    const bal = await connection.getTokenAccountBalance(ata);
    return bal.value.uiAmount ?? 0;
  } catch {
    return 0; // no token account yet
  }
}

export async function solBalance(
  connection: Connection,
  owner: PublicKey,
): Promise<number> {
  try {
    return (await connection.getBalance(owner)) / 1e9;
  } catch {
    return 0;
  }
}

// --- Faucet -----------------------------------------------------------------
// Hosted pm-amm faucet: 1,000 mUSDC per claim (1 / wallet / hour), plus a
// devnet SOL drip for low-balance wallets. No secret needed client-side.

export interface FaucetResult {
  ok: boolean;
  signature?: string;
  amount?: number;
  sol?: number;
  /** Faucet's own reason for skipping the SOL drip, e.g. "reserve". */
  solSkipped?: string;
  error?: string;
  retryAfterSecs?: number;
}

export async function claimFaucet(
  wallet: PublicKey,
  role: "player" | "builder" = "player",
): Promise<FaucetResult> {
  const res = await fetch(FAUCET_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet: wallet.toBase58(), role }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      error: body.error ?? `faucet ${res.status}`,
      retryAfterSecs: Number(res.headers.get("Retry-After") ?? 0) || undefined,
    };
  }
  return {
    ok: true,
    signature: body.signature,
    amount: body.amount,
    sol: body.sol,
    solSkipped: body.solSkipped,
  };
}

// --- Burner wallet (browser-only, devnet only) ------------------------------
// A throwaway keypair stored in localStorage so a judge can trade in one tap
// without installing a wallet. The key never leaves the browser and only ever
// holds worthless devnet mUSDC + devnet SOL. "Forget burner" wipes it.

const BURNER_KEY = "solana-perps-burner-v1";

export function loadBurner(): Keypair | null {
  try {
    const raw = localStorage.getItem(BURNER_KEY);
    if (!raw) return null;
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
  } catch {
    return null;
  }
}

export function createBurner(): Keypair {
  const kp = Keypair.generate();
  localStorage.setItem(BURNER_KEY, JSON.stringify(Array.from(kp.secretKey)));
  return kp;
}

export function forgetBurner(): void {
  localStorage.removeItem(BURNER_KEY);
}

// --- Local metadata for markets created in this app -------------------------
// The chain only stores a 1..64-byte name, so the human-readable "how to
// verify this market" note lives in localStorage, keyed by market PDA.

export interface MarketMeta {
  question: string;
  verify: string;
  verifyUrl?: string;
  category: string;
  createdAt: number;
}

const META_KEY = "solana-perps-market-meta-v1";
const MY_MARKETS_KEY = "solana-perps-my-markets-v1";

export function saveMarketMeta(pda: string, meta: MarketMeta): void {
  try {
    const all = JSON.parse(localStorage.getItem(META_KEY) ?? "{}");
    all[pda] = meta;
    localStorage.setItem(META_KEY, JSON.stringify(all));
    const mine = JSON.parse(localStorage.getItem(MY_MARKETS_KEY) ?? "[]");
    if (!mine.includes(pda)) {
      mine.push(pda);
      localStorage.setItem(MY_MARKETS_KEY, JSON.stringify(mine));
    }
  } catch {
    /* localStorage unavailable — metadata is a nice-to-have */
  }
}

export function getMarketMeta(pda: string): MarketMeta | null {
  try {
    const all = JSON.parse(localStorage.getItem(META_KEY) ?? "{}");
    return all[pda] ?? null;
  } catch {
    return null;
  }
}

export function getMyMarkets(): string[] {
  try {
    return JSON.parse(localStorage.getItem(MY_MARKETS_KEY) ?? "[]");
  } catch {
    return [];
  }
}

// --- Formatting --------------------------------------------------------------

export function fmtPct(price: number): string {
  return `${(price * 100).toFixed(1)}%`;
}

export function fmtUsdc(n: number): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function fmtCountdown(secs: number): string {
  if (secs <= 0) return "ended";
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function fmtTime(ts: number): string {
  return new Date(ts * 1000).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
