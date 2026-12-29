import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { RUNZO_API } from "@/lib/courier";

/**
 * Small Runzo airway bills drawn by us: labels 70% of the A4 width (8 mm left margin) × 99 mm, one per row, 3 per A4 sheet (owner, 29 Dec), with cut lines.
 * Runzo's own /labels PDF is a wide strip (a third of an A4) that doesn't fit our parcels.
 * The barcode is Code 128 of the Runzo tracking number, the same thing their label carries.
 */
export type RunzoLabelOrder = {
  order_number: string | null;
  customer_name: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  total: number | null;
  tracking_number: string;
  created_at: string | null;
  postex_history: { zone?: string; service?: string; cod_amount?: number } | null;
  items: { name: string; qty: number }[];
  note: string;
};

const SHIPPER = { name: "Homiqo", phone: "0308 5699469", address: "House no. 114 C Palm City, near purana Kahna, Lahore" };

// Code 128 bar/space widths for values 0..105, then the stop pattern.
const C128 = (
  "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 " +
  "221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 " +
  "231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 " +
  "314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 " +
  "111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 " +
  "114131 311141 411131 211412 211214 211232"
).split(" ");
const C128_STOP = "2331112";

/** Code 128 (set B) as module widths, bars and spaces alternating, starting with a bar. */
export function code128(text: string): number[] {
  const vals = [...text].map((c) => c.charCodeAt(0) - 32).filter((v) => v >= 0 && v < 95);
  const codes = [104, ...vals];
  const check = codes.reduce((s, v, i) => s + v * (i || 1), 0) % 103;
  return [...codes, check].flatMap((v) => [...C128[v]].map(Number)).concat([...C128_STOP].map(Number));
}

const clean = (s: unknown) => String(s ?? "").normalize("NFKD").replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, " ").trim();

function wrap(text: string, font: PDFFont, size: number, width: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of clean(text).split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= width) line = next;
    else {
      if (line) lines.push(line);
      line = word;
      while (font.widthOfTextAtSize(line, size) > width && line.length > 1) line = line.slice(0, -1);
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].replace(/.{0,2}$/, "..");
  }
  return lines;
}

const fmtRs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-US")}`;

function drawLabel(page: PDFPage, o: RunzoLabelOrder, x0: number, y0: number, w: number, h: number, f: PDFFont, b: PDFFont) {
  const black = rgb(0, 0, 0), grey = rgb(0.4, 0.4, 0.4);
  const pad = 10, L = x0 + pad, R = x0 + w - pad, W = R - L;
  let y = y0 + h - pad;
  const text = (s: string, x: number, yy: number, size: number, font = f, color = black) => page.drawText(clean(s), { x, y: yy, size, font, color });
  const right = (s: string, yy: number, size: number, font = f, color = black) => text(s, R - font.widthOfTextAtSize(clean(s), size), yy, size, font, color);
  const rule = (yy: number) => page.drawLine({ start: { x: L, y: yy }, end: { x: R, y: yy }, thickness: 0.7, color: black });

  // header: RUNZO · service + zone
  const svc = o.postex_history?.service === "same_day" ? "SAME DAY" : "OVERNIGHT";
  y -= 13;
  text("RUNZO", L, y, 14, b);
  const tag = `${svc}${o.postex_history?.zone ? ` · ${o.postex_history.zone}` : ""}`.replace("·", "-");
  const tw = b.widthOfTextAtSize(tag, 10) + 10;
  page.drawRectangle({ x: R - tw, y: y - 4, width: tw, height: 16, borderColor: black, borderWidth: 1.2 });
  text(tag, R - tw + 5, y, 10, b);
  y -= 7;
  rule(y);

  // barcode + tracking number
  const mods = code128(o.tracking_number);
  const total = mods.reduce((s, m) => s + m, 0);
  const unit = Math.min(1.3, (W - 10) / total);
  const bw = total * unit, bh = 38;
  let bx = L + (W - bw) / 2;
  y -= 5 + bh;
  mods.forEach((m, i) => {
    if (i % 2 === 0) page.drawRectangle({ x: bx, y, width: m * unit, height: bh, color: black });
    bx += m * unit;
  });
  y -= 13;
  const tn = clean(o.tracking_number);
  text(tn, L + (W - b.widthOfTextAtSize(tn, 12)) / 2, y, 12, b);
  y -= 11;
  const booked = o.created_at ? new Date(o.created_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Asia/Karachi" }) : "";
  const ref = `ORDER ${o.order_number || ""}${booked ? `  -  ${booked}` : ""}`;
  text(ref, L + (W - f.widthOfTextAtSize(clean(ref), 8.5)) / 2, y, 8.5, f, grey);
  y -= 6;
  rule(y);

  // COD
  const cod = Number(o.postex_history?.cod_amount ?? o.total ?? 0);
  y -= 19;
  text("COLLECT COD", L, y + 4, 8, b, grey);
  right(fmtRs(cod), y, 18, b);
  y -= 7;
  rule(y);

  // consignee
  y -= 10;
  text("CONSIGNEE", L, y, 7, b, grey);
  right(clean(o.city || "").toUpperCase(), y - 2, 11, b);
  y -= 13;
  text(wrap(o.customer_name || "", b, 11.5, W, 1)[0] || "", L, y, 11.5, b);
  y -= 13;
  text(o.phone || "", L, y, 11.5, b);
  const addr = wrap([o.address, o.city].filter(Boolean).join(", "), f, 9.5, W, 3);
  for (const line of addr) { y -= 11.5; text(line, L, y, 9.5); }
  y -= 6;
  rule(y);

  // shipper
  y -= 10;
  text("SHIPPER", L, y, 7, b, grey);
  right(`${SHIPPER.name} - ${SHIPPER.phone}`, y, 8, b);
  y -= 9;
  text(wrap(SHIPPER.address, f, 7, W, 1)[0], L, y, 7, f, grey);
  y -= 5;
  rule(y);

  // contents + rider note, in what's left
  y -= 9;
  const contents = o.items.map((i) => `${i.qty} x ${i.name}`).join(", ") || "-";
  text("CONTENTS", L, y, 7, b, grey);
  const cl = wrap(contents, f, 8, W - 42, 2);
  cl.forEach((line, i) => text(line, L + 42, y - i * 9.5, 8));
  y -= 9.5 * cl.length + 2;
  text("NOTES", L, y, 7, b, grey);
  const room = Math.max(1, Math.floor((y - (y0 + 4)) / 9) + 1);
  wrap(o.note, f, 7.5, W - 42, Math.min(room, 3)).forEach((line, i) => text(line, L + 42, y - i * 9, 7.5));
}

/** A4 PDF with the orders' Runzo labels: one per row, 3 per sheet. Each label is 70% of the A4 width with a small
 *  margin on the left; the dashed line on its right is where it is torn to fit the flyer (owner, 29 Dec). */
const LEFT_GAP = 8 * 2.835; // 8 mm
const LABEL_SHARE = 0.7;
export async function runzoSmallLabels(orders: RunzoLabelOrder[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const b = await doc.embedFont(StandardFonts.HelveticaBold);
  const PW = 595.28, PH = 841.89, w = PW * LABEL_SHARE, h = PH / 3, x0 = LEFT_GAP, xr = x0 + w;
  for (let i = 0; i < orders.length; i += 3) {
    const page = doc.addPage([PW, PH]);
    const batch = orders.slice(i, i + 3);
    batch.forEach((o, k) => drawLabel(page, o, x0, PH - (k + 1) * h, w, h, f, b));
    const dash = { thickness: 0.6, color: rgb(0.6, 0.6, 0.6), dashArray: [5, 4] };
    page.drawLine({ start: { x: xr, y: Math.max(10, PH - batch.length * h) }, end: { x: xr, y: PH - 10 }, ...dash });
    for (let k = 1; k <= batch.length; k++) {
      const yy = PH - k * h;
      if (yy > 1) page.drawLine({ start: { x: 10, y: yy }, end: { x: xr, y: yy }, ...dash });
    }
  }
  return doc.save();
}

/** Runzo used to mark a parcel Ready for Pickup when its label PDF was downloaded; with our own labels, do it ourselves. */
export async function runzoMarkReady(key: string, trackingNos: string[]) {
  await Promise.all(
    trackingNos.map((no) =>
      fetch(`${RUNZO_API}/bookings/${encodeURIComponent(no)}/ready`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, cache: "no-store" }).catch(() => null),
    ),
  );
}

type Supa = { from: (t: string) => any; rpc: (fn: string, args?: Record<string, unknown>) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Loads what the labels need for these Runzo orders (in the given order) and draws them. */
export async function runzoLabelsFor(supabase: Supa, orderIds: string[]): Promise<{ pdf: Uint8Array; trackingNos: string[] } | null> {
  const { data } = await supabase
    .from("orders")
    .select("id, order_number, customer_name, phone, address, city, total, notes, tracking_number, created_at, postex_history, order_items(product_name, quantity)")
    .in("id", orderIds);
  const rows = ((data || []) as Record<string, any>[]).filter((r) => r.tracking_number); // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!rows.length) return null;
  const byId = new Map(rows.map((r) => [r.id as string, r]));
  const orders: RunzoLabelOrder[] = [];
  for (const id of orderIds) {
    const r = byId.get(id);
    if (!r) continue;
    let extra = "";
    if (r.notes) {
      const { data: rn } = await supabase.rpc("rider_note", { p: r.notes });
      extra = rn ? ` ${rn}` : "";
    }
    orders.push({
      order_number: r.order_number,
      customer_name: r.customer_name,
      phone: r.phone,
      address: r.address,
      city: r.city,
      total: r.total,
      tracking_number: r.tracking_number,
      created_at: r.created_at,
      postex_history: r.postex_history,
      items: ((r.order_items || []) as { product_name: string; quantity: number }[]).map((i) => ({ name: i.product_name, qty: i.quantity })),
      note: `Parcel allowed to open. Call Homiqo 0305 4471454 before cancelling.${extra}`,
    });
  }
  return { pdf: await runzoSmallLabels(orders), trackingNos: orders.map((o) => o.tracking_number) };
}
