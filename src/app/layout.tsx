import type { Metadata } from "next";
import Link from "next/link";
import { SolanaProvider } from "@/components/solana-provider";
import { WalletBar } from "@/components/wallet-bar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Solana Predict — prediction markets on Solana devnet",
  description:
    "Trade YES/NO on real crypto events with the pm-AMM engine. Devnet only — play money, real product.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <SolanaProvider>
          <div className="mx-auto min-h-screen max-w-5xl px-4 pb-16">
            <header className="flex items-center justify-between py-5">
              <Link href="/" className="flex items-baseline gap-2">
                <span className="text-xl font-bold tracking-tight text-zinc-50">
                  Solana Predict
                </span>
                <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-xs font-medium text-violet-300">
                  devnet · play money
                </span>
              </Link>
              <nav className="flex items-center gap-4 text-sm">
                <Link href="/" className="text-zinc-300 hover:text-white">
                  Markets
                </Link>
                <Link
                  href="/create"
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-black hover:bg-emerald-400"
                >
                  + Create market
                </Link>
              </nav>
            </header>
            <WalletBar />
            <main className="mt-6">{children}</main>
            <footer className="mt-16 border-t border-zinc-800 pt-4 text-xs leading-relaxed text-zinc-500">
              Built on pm-AMM (Paradigm pm-AMM curve) · program{" "}
              <span className="font-mono">
                GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y
              </span>{" "}
              · devnet only — mUSDC has no value, nothing here touches
              mainnet or real money. Resolution is manual (market creator);
              see the README for the verification source of each market.
            </footer>
          </div>
        </SolanaProvider>
      </body>
    </html>
  );
}
