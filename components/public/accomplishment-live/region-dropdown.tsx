"use client";

import { ChevronRight, Droplets, FileDown, Home, MapPin, Waves, type LucideIcon } from "lucide-react";
import type { VisibleRegion } from "@/features/accomplishment/lib/rollup";
import type { AccomplishmentData } from "@/features/accomplishment/types";
import { downloadRegionsPdf } from "@/components/public/accomplishment-live/region-pdf";
import type { Selection } from "@/components/public/accomplishment-live/regions";
import { Meter, pctText, recordProgress } from "@/components/public/accomplishment-live/shared";
import { deoName, recordType, regionLabel, type RecordType } from "@/features/accomplishment/lib/rollup";

export const TYPE_ICON: Record<RecordType, { icon: LucideIcon; label: string; color: string }> = {
  waterway: { icon: Waves, label: "Waterway", color: "var(--dpwh-blue)" },
  drainage: { icon: Droplets, label: "Drainage", color: "#0d9488" },
  isf: { icon: Home, label: "ISF", color: "var(--dpwh-orange)" },
};

/** Leading icon of a record row: its type (waterway, drainage or ISF), or the map pin when [showType] is off. */
export function RowIcon({ type, showType = true }: { type: RecordType; showType?: boolean }) {
  if (!showType) return <MapPin className="size-4 shrink-0 text-[var(--dpwh-orange)]" aria-hidden />;
  const t = TYPE_ICON[type];
  const Icon = t.icon;
  return (
    <span className="flex w-9 shrink-0 flex-col items-center gap-0.5" style={{ color: t.color }}>
      <Icon className="size-4" aria-label={t.label} />
      <span className="text-[8px] font-bold uppercase leading-none tracking-wide">{t.label}</span>
    </span>
  );
}

/** The waterways and drainages of one region, opened under its row; each opens on the map or in its details. */
export function RegionDropdown({
  region,
  scale,
  types,
  onInfo,
}: {
  region: VisibleRegion;
  scale: AccomplishmentData["scale"];
  types: RecordType[];
  onInfo: (sel: Selection) => void;
}) {
  const code = regionLabel(region).code;
  return (
    <div className="mb-1 ml-1 overflow-hidden rounded-xl border border-[var(--dpwh-border)] bg-white sm:ml-7">
      <div className="flex items-center justify-between gap-2 border-b border-[#e3e8ef] bg-[#f6f8fb] px-3 py-1.5">
        <p className="text-[11px] font-semibold text-[var(--dpwh-muted)]">
          {region.ways.length} record{region.ways.length === 1 ? "" : "s"} · tap one for its details, map and photos
        </p>
        <button type="button" onClick={() => void downloadRegionsPdf([region], scale, types)} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold text-[var(--dpwh-blue)] hover:bg-white">
          <FileDown className="size-4" aria-hidden /> PDF
        </button>
      </div>
      <div>
        {region.sites.map((s) => (
          <section key={s.n}>
            <h4 className="flex items-center gap-2 border-l-4 border-[var(--dpwh-orange)] bg-[var(--dpwh-blue-dark)] px-3 py-2 font-display text-base font-bold uppercase leading-tight tracking-wide text-white">
              <span className="min-w-0 flex-1">{s.n}</span>
              <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 font-sans text-[11px] font-bold normal-case tracking-normal text-[var(--dpwh-gold)]">{s.w.length}</span>
            </h4>
            <ul className="divide-y divide-[#eef1f5]">
              {s.w.map((w) => {
                const pct = recordProgress(w, scale);
                return (
                  <li key={w.n} className="flex items-stretch">
                    <button type="button" onClick={() => onInfo({ record: w, region: code, site: s.n })} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left hover:bg-[#f3f6fa]">
                      <RowIcon type={recordType(w)} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-[var(--dpwh-text)]">{w.n}</span>
                        <span className="block truncate text-[11px] text-[var(--dpwh-muted)]">{[w.x?.city, deoName(w.o)].filter(Boolean).join(" · ")}</span>
                        <Meter pct={pct} className="mt-1 h-1" />
                      </span>
                      <span className="w-11 shrink-0 text-right font-display text-base font-bold tabular-nums text-[var(--dpwh-blue-dark)]">{pctText(pct, 0)}</span>
                      <ChevronRight className="size-4 shrink-0 text-[var(--dpwh-muted)]" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
