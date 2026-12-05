import type { jsPDF as JsPdf } from "jspdf";
import {
  deoName,
  recordPct,
  recordType,
  regionLabel,
  statusCounts,
  volumeTotals,
  WORK_STATUS,
  WORK_STATUS_ORDER,
  workStatus,
  type RecordType,
  type VisibleRegion,
  type WorkStatus,
} from "@/features/accomplishment/lib/rollup";
import type { AccomplishmentData, AccomplishmentRecord } from "@/features/accomplishment/types";

/*
 * Region report as a real PDF file (A4 landscape), made in the browser with jsPDF + jspdf-autotable (loaded only
 * when a PDF is asked for). Per region: the figures, a table by District Engineering Office, then every site
 * with its records (city, DEO, type, status, planned and removed silt, progress). Used by the region sheet,
 * the region dropdown and the Overview "PDF" of the opened regions.
 */

type Scale = AccomplishmentData["scale"];
type Rgb = [number, number, number];

const NAVY: Rgb = [0, 40, 85];
const BLUE: Rgb = [0, 56, 168];
const ORANGE: Rgb = [245, 126, 32];
const GOLD: Rgb = [252, 209, 22];
const TEXT: Rgb = [15, 23, 42];
const MUTED: Rgb = [100, 116, 139];
const LINE: Rgb = [214, 222, 232];
const STRIPE: Rgb = [245, 248, 252];
const STATUS_RGB: Record<WorkStatus, Rgb> = {
  done: [22, 128, 61],
  ongoing: [0, 86, 179],
  pending: [180, 110, 0],
  none: [100, 116, 139],
};
const TYPE_WORD: Record<RecordType, string> = { waterway: "Waterway", drainage: "Drainage", isf: "ISF" };
const TYPES_WORD: Record<RecordType, string> = { waterway: "Waterways", drainage: "Drainage", isf: "ISF" };
const NO_DEO = "Not given";

const PAGE_W = 297;
const PAGE_H = 210;
const M = 12;

const num = (n: number | null | undefined) => (n === null || n === undefined ? "-" : Math.round(n).toLocaleString("en-US"));
const pctText = (p: number | null, digits = 1) => (p === null ? "-" : `${p.toFixed(digits)}%`);
const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** Helvetica in jsPDF only knows Latin-1 (plus a few signs): curly quotes and dashes are written plainly. */
const clean = (s: string) =>
  s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^\u0000-ÿ]/g, "");

async function logoDataUrl(): Promise<string | null> {
  try {
    const blob = await (await fetch("/brand/oplan-kontra-baha-logo.png")).blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

interface DeoRow {
  name: string;
  ways: AccomplishmentRecord[];
}

function byDeo(ways: AccomplishmentRecord[]): DeoRow[] {
  const groups = new Map<string, AccomplishmentRecord[]>();
  for (const w of ways) {
    const name = deoName(w.o) || NO_DEO;
    groups.set(name, [...(groups.get(name) ?? []), w]);
  }
  return [...groups.entries()]
    .map(([name, list]) => ({ name, ways: list }))
    .sort((a, b) => Number(a.name === NO_DEO) - Number(b.name === NO_DEO) || b.ways.length - a.ways.length || a.name.localeCompare(b.name));
}

/** Silt removed against the plan, as a percent (null without a plan). */
function removedPct(ways: AccomplishmentRecord[]): number | null {
  const v = volumeTotals(ways);
  return v.plan > 0 ? (100 * v.acc) / v.plan : null;
}

function drawBar(doc: JsPdf, x: number, y: number, w: number, h: number, pct: number | null) {
  doc.setFillColor(226, 232, 240);
  doc.roundedRect(x, y, w, h, h / 2, h / 2, "F");
  if (pct !== null && pct > 0) {
    const fill = Math.max(h, (w * Math.min(100, pct)) / 100);
    doc.setFillColor(...(pct >= 100 ? STATUS_RGB.done : BLUE));
    doc.roundedRect(x, y, fill, h, h / 2, h / 2, "F");
  }
}

function header(doc: JsPdf, logo: string | null, subtitle: string, generated: string) {
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, PAGE_W, 22, "F");
  doc.setFillColor(...ORANGE);
  doc.rect(0, 22, PAGE_W * 0.62, 1.2, "F");
  doc.setFillColor(...GOLD);
  doc.rect(PAGE_W * 0.62, 22, PAGE_W * 0.38, 1.2, "F");
  let x = M;
  if (logo) {
    try {
      doc.addImage(logo, "PNG", M, 3.2, 14, 15.9);
      x = M + 18;
    } catch {
      // Without the logo the title starts at the margin.
    }
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("OPLAN KONTRA BAHA", x, 10.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(255, 214, 170);
  doc.text(clean(subtitle), x, 16);
  doc.setTextColor(220, 228, 240);
  doc.text(`Generated ${generated}`, PAGE_W - M, 10.5, { align: "right" });
  doc.text("Department of Public Works and Highways", PAGE_W - M, 16, { align: "right" });
}

function regionSection(doc: JsPdf, region: VisibleRegion, scale: Scale, startY: number): void {
  const label = regionLabel(region);
  const volume = volumeTotals(region.ways);
  const counts = statusCounts(region.ways, scale);
  let y = startY;

  doc.setTextColor(...NAVY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text(clean(label.code.toUpperCase()), M, y);
  const codeWidth = doc.getTextWidth(clean(label.code.toUpperCase()));
  if (label.name) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(...MUTED);
    doc.text(clean(label.name), M + codeWidth + 3, y);
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(...BLUE);
  doc.text(pctText(region.pct), PAGE_W - M, y, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(...MUTED);
  doc.text("PROGRESS", PAGE_W - M, y + 4, { align: "right" });

  y += 4;
  drawBar(doc, M, y, PAGE_W - 2 * M - 30, 2.2, region.pct);

  // Figure boxes: sites, records, silt removed, then the records by status.
  y += 5;
  const boxes: { label: string; value: string; color?: Rgb }[] = [
    { label: "Sites", value: num(region.sites.length) },
    { label: "Records", value: num(region.ways.length) },
    { label: "Silt removed (m³)", value: volume.plan ? `${num(volume.acc)} of ${num(volume.plan)}` : num(volume.acc) },
    ...WORK_STATUS_ORDER.map((st) => ({ label: WORK_STATUS[st].label, value: num(counts[st]), color: STATUS_RGB[st] })),
  ];
  const widths = boxes.map((b) => (b.label.startsWith("Silt") ? 62 : 26));
  const gap = (PAGE_W - 2 * M - widths.reduce((a, b) => a + b, 0)) / (boxes.length - 1);
  let bx = M;
  boxes.forEach((b, i) => {
    const w = widths[i]!;
    doc.setFillColor(...STRIPE);
    doc.setDrawColor(...LINE);
    doc.roundedRect(bx, y, w, 13, 1.5, 1.5, "FD");
    if (b.color) {
      doc.setFillColor(...b.color);
      doc.rect(bx, y + 1.5, 0.9, 10, "F");
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...(b.color ?? NAVY));
    doc.text(b.value, bx + 3, y + 6.2);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(...MUTED);
    doc.text(b.label.toUpperCase(), bx + 3, y + 10.6);
    bx += w + gap;
  });
  y += 19;

  // By District Engineering Office.
  const deos = byDeo(region.ways);
  sectionTitle(doc, "By District Engineering Office (DEO)", y);
  y += 2;
  const deoBody = deos.map((d) => {
    const c = statusCounts(d.ways, scale);
    const v = volumeTotals(d.ways);
    return [clean(d.name), num(d.ways.length), num(c.done), num(c.ongoing), num(c.pending), num(c.none), num(v.plan), num(v.acc), pctText(removedPct(d.ways))];
  });
  const totalVolume = volumeTotals(region.ways);
  tableAt(doc, y, {
    head: [["DEO", "Records", "Completed", "Ongoing", "Not started", "No report", "Planned (m³)", "Removed (m³)", "Removed"]],
    body: deoBody,
    foot: [["Total", num(region.ways.length), num(counts.done), num(counts.ongoing), num(counts.pending), num(counts.none), num(totalVolume.plan), num(totalVolume.acc), pctText(removedPct(region.ways))]],
    numericFrom: 1,
    columnStyles: { 0: { cellWidth: 82, fontStyle: "bold" } },
  });

  // Every site and its records.
  region.sites.forEach((site) => {
    let top = lastY(doc) + 8;
    if (top > PAGE_H - 40) {
      doc.addPage();
      top = M + 6;
    }
    const sv = volumeTotals(site.w);
    doc.setFillColor(...NAVY);
    doc.rect(M, top - 4.6, PAGE_W - 2 * M, 7, "F");
    doc.setFillColor(...ORANGE);
    doc.rect(M, top - 4.6, 1.2, 7, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(clean(site.n.toUpperCase()), M + 3.5, top);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...GOLD);
    const siteNote = `${plural(site.w.length, "record")}${sv.plan ? ` · ${num(sv.acc)} of ${num(sv.plan)} m³` : ""} · ${pctText(site.pct)}`;
    doc.text(siteNote, PAGE_W - M - 3, top, { align: "right" });

    const statuses = site.w.map((w) => workStatus(w, scale));
    const pcts = site.w.map((w) => recordPct(w, scale));
    tableAt(doc, top + 2.4, {
      head: [["#", "Waterway / drainage", "City / municipality", "DEO", "Type", "Status", "Planned (m³)", "Removed (m³)", "Progress"]],
      body: site.w.map((w, i) => [
        String(i + 1),
        clean(w.n),
        clean(w.x?.city ?? "-"),
        clean(deoName(w.o) || NO_DEO),
        TYPE_WORD[recordType(w)],
        WORK_STATUS[statuses[i]!].label,
        num(w.p),
        num(w.v),
        pctText(pcts[i] ?? null, 0),
      ]),
      numericFrom: 6,
      columnStyles: {
        0: { cellWidth: 8, halign: "right", textColor: MUTED },
        1: { cellWidth: 64, fontStyle: "bold" },
        2: { cellWidth: 34 },
        3: { cellWidth: 52 },
        4: { cellWidth: 18 },
        5: { cellWidth: 22 },
        8: { cellWidth: 30 },
      },
      status: (row) => statuses[row],
      progress: (row) => pcts[row] ?? null,
    });
  });
}

function sectionTitle(doc: JsPdf, text: string, y: number) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...ORANGE);
  doc.text(text.toUpperCase(), M, y);
}

const lastY = (doc: JsPdf) => (doc as JsPdf & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? M;

interface TableSpec {
  head: string[][];
  body: string[][];
  foot?: string[][];
  numericFrom: number;
  columnStyles?: Record<number, Record<string, unknown>>;
  status?: (row: number) => WorkStatus | undefined;
  progress?: (row: number) => number | null;
}

let autoTableFn: ((doc: JsPdf, options: Record<string, unknown>) => void) | null = null;

function tableAt(doc: JsPdf, startY: number, spec: TableSpec) {
  const columns = spec.head[0]!.length;
  const columnStyles: Record<number, Record<string, unknown>> = {};
  for (let c = spec.numericFrom; c < columns; c++) columnStyles[c] = { halign: "right" };
  for (const [key, style] of Object.entries(spec.columnStyles ?? {})) columnStyles[Number(key)] = { ...columnStyles[Number(key)], ...style };
  const progressColumn = spec.progress ? columns - 1 : -1;
  autoTableFn!(doc, {
    startY,
    head: spec.head,
    body: spec.body,
    foot: spec.foot,
    showFoot: "lastPage",
    margin: { left: M, right: M, top: M + 4, bottom: 14 },
    theme: "grid",
    styles: { font: "helvetica", fontSize: 7.6, cellPadding: { top: 1.6, bottom: 1.6, left: 1.8, right: 1.8 }, textColor: TEXT, lineColor: LINE, lineWidth: 0.15, overflow: "linebreak", valign: "middle" },
    headStyles: { fillColor: BLUE, textColor: [255, 255, 255], fontStyle: "bold", fontSize: 7.2, halign: "left" },
    footStyles: { fillColor: [232, 240, 250], textColor: NAVY, fontStyle: "bold" },
    alternateRowStyles: { fillColor: STRIPE },
    columnStyles,
    didParseCell: (data: { section: string; column: { index: number }; row: { index: number }; cell: { styles: Record<string, unknown>; text: string[] } }) => {
      if ((data.section === "head" || data.section === "foot") && data.column.index >= spec.numericFrom) data.cell.styles.halign = "right";
      if (data.section !== "body") return;
      const st = spec.status?.(data.row.index);
      if (st && data.column.index === 5) {
        data.cell.styles.textColor = STATUS_RGB[st];
        data.cell.styles.fontStyle = "bold";
      }
      if (data.column.index === progressColumn) data.cell.styles.cellPadding = { top: 1.6, bottom: 1.6, left: 16, right: 1.8 };
    },
    didDrawCell: (data: { section: string; column: { index: number }; row: { index: number }; cell: { x: number; y: number; height: number } }) => {
      if (data.section !== "body" || data.column.index !== progressColumn || !spec.progress) return;
      drawBar(doc, data.cell.x + 1.8, data.cell.y + data.cell.height / 2 - 0.9, 13, 1.8, spec.progress(data.row.index));
    },
  });
}

function footers(doc: JsPdf, note: string, continued: Map<number, string>) {
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    const title = continued.get(i);
    if (title) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...NAVY);
      doc.text(clean(`${title} (continued)`), M, 10);
      doc.setFillColor(...ORANGE);
      doc.rect(M, 11.6, 22, 0.7, "F");
    }
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.line(M, PAGE_H - 9, PAGE_W - M, PAGE_H - 9);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(clean(note), M, PAGE_H - 5.5);
    doc.text(`Page ${i} of ${pages}`, PAGE_W - M, PAGE_H - 5.5, { align: "right" });
  }
}

/** Builds the PDF of the given regions (each on its own pages) and downloads it. */
export async function downloadRegionsPdf(regions: VisibleRegion[], scale: Scale, types: RecordType[]): Promise<void> {
  if (!regions.length) return;
  const [{ jsPDF }, autoTableModule, logo] = await Promise.all([import("jspdf"), import("jspdf-autotable"), logoDataUrl()]);
  autoTableFn = autoTableModule.autoTable as unknown as typeof autoTableFn;

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
  const now = new Date();
  const generated = now.toLocaleString("en-PH", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Manila" });
  const typeWords = (types.length ? types : (["waterway"] as RecordType[])).map((t) => TYPES_WORD[t]).join(" + ");
  const single = regions.length === 1 ? regionLabel(regions[0]!) : null;
  const subtitle = `Dredging, desilting and declogging accomplishment · ${typeWords}${single ? ` · ${single.code}` : ` · ${regions.length} regions`}`;
  doc.setProperties({ title: single ? `OKB Accomplishment - ${single.code}` : "OKB Accomplishment - regions", subject: subtitle, author: "Oplan Kontra Baha", creator: "OKB website" });

  // Pages after a region's first get a "continued" line with the region's name.
  const continued = new Map<number, string>();
  regions.forEach((region, i) => {
    if (i > 0) doc.addPage();
    const first = doc.getNumberOfPages();
    header(doc, logo, subtitle, generated);
    regionSection(doc, region, scale, 34);
    const label = regionLabel(region);
    for (let page = first + 1; page <= doc.getNumberOfPages(); page++) continued.set(page, [label.code.toUpperCase(), label.name].filter(Boolean).join(" · "));
  });
  footers(doc, `Oplan Kontra Baha · ${typeWords} · progress from the OKB SSOT as of ${generated} · DEO from each record's Office column`, continued);

  const day = now.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const name = single ? slug(single.code) : `${regions.length}-regions`;
  doc.save(`okb-accomplishment-${name}-${day}.pdf`);
}
