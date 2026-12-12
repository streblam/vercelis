import { connection } from "next/server";
import { getSyncStatus } from "@/lib/flights";
import { SyncButton } from "./sync-button";

const SOURCE = {
  ourairports: { name: "OurAirports", href: "https://ourairports.com/data/", what: "reālas lidostas, aprēķināti lidojumu ilgumi" },
  aerodatabox: { name: "AeroDataBox", href: "https://aerodatabox.com", what: "reāls Rīgas lidostas lidojumu saraksts" },
} as const;

export async function SiteFooter() {
  await connection();
  const status = await getSyncStatus().catch(() => null);
  const source = status?.last_success_source ? SOURCE[status.last_success_source] : null;

  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:px-6 md:grid-cols-[1fr_auto] md:items-center">
        <div className="space-y-1 text-sm">
          <p className="font-medium text-ink">
            Lidojumu dati
            {source && (
              <>
                {": "}
                <a href={source.href} target="_blank" rel="noreferrer" className="underline decoration-line-strong underline-offset-2 hover:decoration-ink">
                  {source.name}
                </a>
              </>
            )}
          </p>
          <p className="text-ink-3">
            {source ? `${source.what[0].toUpperCase()}${source.what.slice(1)}. ` : ""}
            Cenas un sēdvietu aizņemtība ir šīs sistēmas dati; maksājumi ir simulēti.
          </p>
        </div>
        <SyncButton
          lastSuccessSecondsAgo={status?.last_success_seconds_ago ?? null}
          lastError={status?.status === "error" ? status.message : null}
        />
      </div>
    </footer>
  );
}

export function SiteFooterSkeleton() {
  return <footer aria-hidden className="mt-16 h-28 border-t border-line" />;
}
