"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SOLSCAN_TX } from "@/lib/constants";
import { durationSecsForPreset, PRESETS } from "@/lib/presets";
import { useSigner, useSigningClient } from "@/components/wallet-bar";
import { fmtTime, saveMarketMeta } from "@/lib/pm";

// Create market: one on-chain call (send.createMarket = initialize_market +
// optional bootstrap deposit in the same tx). The creator becomes the market
// authority — and therefore its resolver.

export default function CreatePage() {
  const router = useRouter();
  const client = useSigningClient();
  const { address } = useSigner();
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [customName, setCustomName] = useState("");
  const [customVerify, setCustomVerify] = useState("");
  const [customHours, setCustomHours] = useState("24");
  const [customPrice, setCustomPrice] = useState("50");
  const [busy, setBusy] = useState(false);
  const [sig, setSig] = useState("");
  const [err, setErr] = useState("");
  const [createdId, setCreatedId] = useState<number | null>(null);

  const preset = useMemo(
    () => PRESETS.find((p) => p.id === presetId) ?? PRESETS[0],
    [presetId],
  );

  const submit = async () => {
    if (!client || !address) return;
    const isCustom = presetId === "custom";
    const name = isCustom ? customName.trim() : preset.name;
    if (!name || name.length > 64) {
      setErr("Market name must be 1–64 characters.");
      return;
    }
    const durationSecs = isCustom
      ? Math.max(Math.round(Number(customHours) * 3600) || 3600, 300)
      : durationSecsForPreset(preset);
    const initialPriceBps = isCustom
      ? Math.min(
          9900,
          Math.max(100, Math.round(Number(customPrice) * 100) || 5000),
        )
      : preset.initialPriceBps;
    const verify = isCustom ? customVerify.trim() : preset.verify;
    const verifyUrl = isCustom ? "" : preset.verifyUrl;
    const question = isCustom ? name : preset.question;
    const category = isCustom ? "Custom" : preset.category;

    setBusy(true);
    setSig("");
    setErr("");
    try {
      const { marketId, marketPda, signature } = await client.send.createMarket({
        name,
        durationSecs,
        initialPriceBps,
        depositUsdc: 50,
      });
      saveMarketMeta(marketPda, {
        question,
        verify:
          verify ||
          "No verification source was written down — ask the creator how this resolves.",
        verifyUrl: verifyUrl || undefined,
        category,
        createdAt: Math.floor(Date.now() / 1000),
      });
      setSig(signature);
      setCreatedId(marketId);
      setTimeout(() => router.push(`/market/${marketId}`), 1200);
    } catch (e) {
      setErr(e instanceof Error ? e.message.split("\n")[0] : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold text-zinc-50">Create a market</h1>
      <p className="mt-2 text-sm leading-relaxed text-zinc-400">
        One transaction creates the market and seeds it with 50 mUSDC of
        liquidity at your starting price. You become its authority — only you
        can resolve it after it ends, against the verification source you
        write down here. Minimum duration is 5 minutes (on-chain rule).
      </p>
      <p className="mt-2 text-sm text-amber-300/90">
        Demo tip for judges: pick the “DEMO: 10-minute market” preset — the
        whole loop (create → trade → resolve → claim) finishes in ~11 minutes.
      </p>

      <label className="mt-6 block text-sm text-zinc-300">
        Market template
        <select
          value={presetId}
          onChange={(e) => setPresetId(e.target.value)}
          className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
        >
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.id === "demo-10min"
                ? " — full-loop demo"
                : ` — ends ${fmtTime(new Date(p.expiresAt).getTime() / 1000)}`}
            </option>
          ))}
          <option value="custom">Custom market…</option>
        </select>
      </label>

      {presetId === "custom" ? (
        <>
          <label className="mt-4 block text-sm text-zinc-300">
            Question (1–64 characters, on-chain name)
            <input
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Will SOL close above $100 by Friday?"
              className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            />
          </label>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="block text-sm text-zinc-300">
              Duration (hours, min 0.1)
              <input
                type="number"
                min="0.1"
                step="0.5"
                value={customHours}
                onChange={(e) => setCustomHours(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
              />
            </label>
            <label className="block text-sm text-zinc-300">
              Starting YES price (%)
              <input
                type="number"
                min="1"
                max="99"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
              />
            </label>
          </div>
          <label className="mt-4 block text-sm text-zinc-300">
            How is it verified? (shown on the market page)
            <textarea
              value={customVerify}
              onChange={(e) => setCustomVerify(e.target.value)}
              rows={3}
              placeholder="e.g. YES wins if CoinGecko shows SOL above $100 at any point before expiry."
              className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            />
          </label>
        </>
      ) : (
        <div className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
          <p className="font-semibold text-zinc-100">{preset.question}</p>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            {preset.verify}
          </p>
          {preset.verifyUrl && (
            <a
              href={preset.verifyUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-block text-sm text-emerald-400 underline"
            >
              Verification source ↗
            </a>
          )}
          <p className="mt-3 text-xs text-zinc-500">
            Category: {preset.category} · starting YES price{" "}
            {(preset.initialPriceBps / 100).toFixed(0)}% · seed liquidity 50
            mUSDC ·{" "}
            {preset.id === "demo-10min"
              ? "duration 10 minutes"
              : `ends ${fmtTime(new Date(preset.expiresAt).getTime() / 1000)}`}
          </p>
        </div>
      )}

      <button
        onClick={submit}
        disabled={!client || !address || busy}
        className="mt-6 w-full rounded-lg bg-emerald-500 px-4 py-2.5 font-semibold text-black hover:bg-emerald-400 disabled:opacity-40"
      >
        {!address
          ? "Connect a wallet or use the burner to create"
          : busy
            ? "Confirm in your wallet…"
            : "Create market (50 mUSDC seed)"}
      </button>
      {err && <p className="mt-2 break-words text-sm text-rose-400">{err}</p>}
      {sig && (
        <p className="mt-2 text-sm text-emerald-400">
          Market #{createdId} created —{" "}
          <a
            href={SOLSCAN_TX(sig)}
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            view transaction ↗
          </a>{" "}
          · opening it…
        </p>
      )}
    </div>
  );
}
