import { PublicKey } from "@solana/web3.js";

// ---------------------------------------------------------------------------
// Devnet only. The pm-AMM program id is the same on devnet and mainnet, so
// the cluster is pinned by the mint + RPC below, never by the program id.
// There is NO mainnet path in this app: no mainnet mint, no mainnet RPC.
// ---------------------------------------------------------------------------
export const PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_PROGRAM_ID ||
    "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y",
);

// Devnet mock USDC (mUSDC), 6 decimals. Real USDC (EPjFWdd5…) is deliberately
// absent from this codebase.
export const USDC_MINT = new PublicKey(
  process.env.NEXT_PUBLIC_USDC_MINT ||
    "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ",
);

export const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com";

export const FAUCET_URL =
  process.env.NEXT_PUBLIC_FAUCET_URL ||
  "https://pm-amm-devnet.vercel.app/api/faucet";

export const USDC_DECIMALS = 6;

export const SOLSCAN_TX = (sig: string) =>
  `https://solscan.io/tx/${sig}?cluster=devnet`;
export const SOLSCAN_ACCOUNT = (addr: string) =>
  `https://solscan.io/account/${addr}?cluster=devnet`;
