/** Couriers booked through their API from the admin: Run Courier (Leopards, all Pakistan — new bookings since 7 Dec 2026),
 *  Runzo (Lahore, overnight) and PostEx (old parcels only, still synced). */
export const isApiCourier = (c?: string | null) => c === "Run Courier" || c === "PostEx" || c === "Runzo";
/** Lahore orders are booked on Runzo — keep in sync with public.is_lahore() in the database. */
export const isLahore = (city?: string | null) => /^(lahore|lhr)\b/i.test((city || "").trim());
/** Runzo only covers Lahore up to Kala Shah Kaku · Al Rehman Garden (Shahdara) · Batapur · Rashid Latif (FPR) ·
 *  Bahria Town (Maraka) · Bahria Orchard. Keep in step with public.runzo_zone() (supabase/runzo_zone.sql). */
export const RUNZO_RING: [number, number][] = [
  [31.735, 74.275], [31.605, 74.505], [31.455, 74.545], [31.4, 74.47],
  [31.355, 74.375], [31.295, 74.2], [31.383, 74.145], [31.64, 74.23],
];
export const OUTSIDE_RUNZO = /\b(muridke|sheikhupura|sheikupura|shekhupura|sharaqpur|sharakpur|kasur|qasur|pattoki|chunian|manga mandi|waga|wagah|wagha|jamber|bhai pheru|phool ?nagar|kot radha kishan|nankana|narang mandi|lalyani|raiwind)\b(?!\s*(road|rd)\b)/i;
/** Runzo's second city (supabase/runzo_faisalabad.sql). Towns beyond it → Run Courier. */
export const isFaisalabad = (city?: string | null) => /^(fais[ae]?l ?a?bad|fais[ae]?la ?bad|faysalabad|fsd|lyallpur|فیصل ?آباد)([^a-z]|$)/i.test((city || "").trim());
export const OUTSIDE_RUNZO_FSD = /\b(jhumra|jhumraj|khurr?ianwala|jaranwala|samundri|tandlianwala|dijkot|satiana|satyana|painsra|pansra|gojra|chiniot)\b(?!\s*(road|rd|by ?pass|by-pass)\b)/i;
/** true = book on Runzo; false = Run Courier (outside Lahore, or a Lahore address beyond Runzo's area). */
export function runzoZone(city?: string | null, address?: string | null, lat?: number | null, lng?: number | null) {
  if (isFaisalabad(city)) {
    const a = address || "";
    if (OUTSIDE_RUNZO_FSD.test(a)) return false;
    if (lat != null && lng != null) return lat >= 31.325 && lat <= 31.525 && lng >= 72.92 && lng <= 73.22;
    return ![...a.toLowerCase().matchAll(/(\d{1,3})\s*-?\s*([jrg])\.?\s?b\b/g)].some((m) => !["117j", "202r", "208r"].includes(m[1] + m[2]));
  }
  if (!isLahore(city)) return false;
  if (OUTSIDE_RUNZO.test(address || "")) return false;
  if (lat == null || lng == null) return true;
  let inside = false;
  for (let i = 0, j = RUNZO_RING.length - 1; i < RUNZO_RING.length; j = i++) {
    const [yi, xi] = RUNZO_RING[i], [yj, xj] = RUNZO_RING[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export const RUNZO_API = "https://api.runzo.pk/v1";

/** Runzo airway-bill PDF for one or more tracking numbers (3 labels per A4, in the given order). Server only. */
export async function runzoLabels(key: string, trackingNos: string[]): Promise<Uint8Array> {
  const res = await fetch(`${RUNZO_API}/labels`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ tracking_nos: trackingNos }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Runzo labels: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return new Uint8Array(await res.arrayBuffer());
}

/** Run Courier's internal booking id (needed for its airway bill): CreateOrder answer `id`, or the synced order list row. */
export const runCourierId = (history: unknown): string | null => {
  const h = (history || {}) as { id?: string | number; order?: { id?: string | number } };
  const id = String(h.id ?? h.order?.id ?? "");
  return /^\d+$/.test(id) ? id : null;
};

const RC_PORTAL = "https://portal.runcourier.com/";

/** One Run Courier airway bill (their invoicehtml page) reduced to the label markup: no scripts, no event handlers. Server only. */
async function runCourierLabelHtml(rcId: string): Promise<{ style: string; label: string } | null> {
  try {
    const res = await fetch(`${RC_PORTAL}invoicehtml.php?order_id=${rcId}&booking=1`, { cache: "no-store" });
    if (!res.ok) return null;
    const html = await res.text();
    const style = (html.match(/<style[^>]*>([\s\S]*?)<\/style>/i) || [])[1] || "";
    const start = html.indexOf('<div class="table_invoice"');
    if (start < 0) return null;
    const end = html.indexOf("<script", start);
    const label = html
      .slice(start, end > start ? end : undefined)
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/javascript:/gi, "");
    return { style: style.replace(/<\/?[a-z][^>]*>/gi, ""), label };
  } catch {
    return null;
  }
}

/** Printable page with Run Courier airway bills, in the given order. `missing` = order numbers whose label could not be loaded. */
export async function runCourierAirwayPage(orders: { order_number: string; rcId: string | null; invoiceUrl?: string | null }[], extraLink?: { href: string; text: string }) {
  const results: ({ style: string; label: string } | null)[] = new Array(orders.length).fill(null);
  for (let i = 0; i < orders.length; i += 6) {
    await Promise.all(orders.slice(i, i + 6).map(async (o, j) => { if (o.rcId) results[i + j] = await runCourierLabelHtml(o.rcId); }));
  }
  const style = results.find((r) => r)?.style || "";
  const missing = orders.filter((_, i) => !results[i]).map((o) => o.order_number);
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  // Run Courier sometimes blocks our server with a robot check: then the viewer's own browser loads the bill (iframe)
  const frameUrl = (o: (typeof orders)[number]) => o.invoiceUrl || (o.rcId ? `${RC_PORTAL}invoicehtml.php?order_id=${o.rcId}&booking=1` : null);
  const labels = orders
    .map((o, i) => {
      const r = results[i];
      if (r) return `<div class="hq-label">${r.label}</div>`;
      const u = frameUrl(o);
      return u ? `<div class="hq-label hq-frame"><iframe src="${esc(u)}" title="${esc(o.order_number)}"></iframe><a class="hq-open" href="${esc(u)}" target="_blank" rel="noopener">Open ${esc(o.order_number)} on Run Courier</a></div>` : "";
    })
    .join("\n");
  const framed = orders.filter((o, i) => !results[i] && frameUrl(o)).length;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<base href="${RC_PORTAL}"><title>Airway bills (${orders.length - missing.length + framed})</title>
<style>${style}</style>
<style>
  body{background:#fff;margin:0}
  .hq-bar{font:14px/1.4 system-ui,sans-serif;padding:12px 16px;background:#f3f4f6;border-bottom:1px solid #ddd;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
  .hq-bar button{font:600 14px system-ui,sans-serif;padding:8px 16px;background:#111;color:#fff;border:0;border-radius:6px;cursor:pointer}
  .hq-bar a{color:#1d4ed8}
  .hq-miss{color:#b91c1c}
  .hq-label{overflow:hidden;break-inside:avoid;page-break-inside:avoid;padding-top:6px}
  .hq-label .table_invoice{float:none;padding-left:0;margin:0 auto}
  .hq-frame iframe{display:block;width:100%;height:560px;border:0}
  .hq-open{font:12px system-ui,sans-serif;color:#1d4ed8;display:block;text-align:right;padding:2px 8px}
  .hq-note{color:#92400e}
  @page{size:A4;margin:6mm}
  @media print{.hq-bar,.hq-open{display:none}.hq-label{zoom:.86}}
</style></head><body>
<div class="hq-bar"><button onclick="window.print()">Print</button>
<span>${orders.length - missing.length + framed} Run Courier airway bill${orders.length - missing.length + framed === 1 ? "" : "s"}</span>
${framed ? `<span class="hq-note">${framed} loaded straight from Run Courier in your browser. If a bill is blank, open portal.runcourier.com once, pass the robot check, then reload this page.</span>` : ""}
${missing.length > framed ? `<span class="hq-miss">Could not load: ${esc(orders.filter((o, i) => !results[i] && !frameUrl(o)).map((o) => o.order_number).join(", "))}</span>` : ""}
${extraLink ? `<a href="${esc(extraLink.href)}" target="_blank" rel="noopener">${esc(extraLink.text)}</a>` : ""}</div>
${labels}
<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},${framed ? 2500 : 400})})</script>
</body></html>`;
}
