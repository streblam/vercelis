"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { button } from "./ui";

type Result = { ok: boolean; message?: string; error?: string };

const relative = new Intl.RelativeTimeFormat("lv", { numeric: "auto" });

function ago(seconds: number) {
  if (seconds < 45) return "tikko";
  if (seconds < 3600) return relative.format(-Math.round(seconds / 60), "minute");
  if (seconds < 86400) return relative.format(-Math.round(seconds / 3600), "hour");
  return relative.format(-Math.round(seconds / 86400), "day");
}

/** Poga lapas apakšā: palaiž datu sinhronizāciju (/api/sync) un atjauno lapu. */
export function SyncButton({ lastSuccessSecondsAgo, lastError }: { lastSuccessSecondsAgo: number | null; lastError: string | null }) {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const busy = syncing || refreshing;

  async function sync() {
    setSyncing(true);
    setResult(null);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const data: Result = await res.json().catch(() => ({ ok: false, error: `Serveris atbildēja ar kļūdu (${res.status}).` }));
      setResult(data);
      if (data.ok) startRefresh(() => router.refresh());
    } catch {
      setResult({ ok: false, error: "Neizdevās sazināties ar serveri. Pārbaudi interneta savienojumu un mēģini vēlreiz." });
    } finally {
      setSyncing(false);
    }
  }

  const statusText = busy
    ? "Ielādē jaunākos datus…"
    : result?.ok
      ? `Atjaunināts tikko · ${result.message}`
      : lastSuccessSecondsAgo !== null
        ? `Atjaunināts ${ago(lastSuccessSecondsAgo)}`
        : "Vēl nav sinhronizēts";

  return (
    <div className="flex flex-col gap-2 md:items-end">
      <div className="flex items-center gap-3">
        <p className="text-sm text-ink-3" aria-live="polite">
          {result?.ok && <span className="mr-1 text-ok" aria-hidden>✓</span>}
          {statusText}
        </p>
        <button type="button" onClick={sync} disabled={busy} className={`${button.secondary} h-10 px-4 text-sm`}>
          <SyncIcon spinning={busy} />
          {busy ? "Sinhronizē…" : "Sinhronizēt datus"}
        </button>
      </div>
      {(result && !result.ok) || (!result && lastError) ? (
        <p role="alert" className="max-w-md text-sm text-danger md:text-right">
          {result?.error ?? `Pēdējā sinhronizācija neizdevās: ${lastError}`}
        </p>
      ) : null}
    </div>
  );
}

function SyncIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={`size-4 ${spinning ? "animate-spin" : ""}`} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M16.5 10a6.5 6.5 0 0 1-11.6 4M3.5 10a6.5 6.5 0 0 1 11.6-4" />
      <path d="M15.5 2.5v3.8h-3.8M4.5 17.5v-3.8h3.8" strokeLinejoin="round" />
    </svg>
  );
}
