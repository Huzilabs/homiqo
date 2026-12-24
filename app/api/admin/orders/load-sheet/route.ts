import { NextResponse } from "next/server";
import { adminClient } from "@/lib/admin-auth";

/** Printable load sheet (rider hand-over list) for the selected booked orders: /api/admin/orders/load-sheet?ids=a,b,c
 *  One page per courier (Leopards via Run Courier, Runzo, …), in the order the ids were given. */
type Row = {
  id: string; order_number: string; courier: string | null; tracking_number: string | null; customer_name: string; phone: string;
  city: string | null; postex_city: string | null; total: number | string; payment_method: string | null;
  order_items: { quantity: number; product_name: string }[] | null;
};

const SHORT: [RegExp, string][] = [
  [/Electric Coffee Beater & Milk Frother/i, "Coffee Beater"],
  [/Portable Mesh Nebulizer Machine/i, "Mesh Nebulizer"],
  [/Neutec Folli-Grow Anti-Hair Fall Shampoo 120ml/i, "Folli-Grow Shampoo"],
];
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const short = (n: string) => SHORT.reduce((s, [re, to]) => s.replace(re, to), n);
const title = (s: string) => s.normalize("NFKC").trim().toLowerCase().replace(/(^|[\s.])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
const rs = (n: number) => n.toLocaleString("en-PK", { maximumFractionDigits: 0 });
const courierName = (c: string | null) => (c === "Run Courier" ? "Leopards (via Run Courier)" : c === "Runzo" ? "Runzo" : c || "Not booked");

export async function GET(req: Request) {
  const supabase = await adminClient();
  if (!supabase) return new NextResponse("Not allowed", { status: 403 });
  const ids = (new URL(req.url).searchParams.get("ids") || "").split(",").filter(Boolean).slice(0, 200);
  if (!ids.length) return new NextResponse("No orders selected", { status: 400 });
  const { data, error } = await supabase
    .from("orders")
    .select("id, order_number, courier, tracking_number, customer_name, phone, city, postex_city, total, payment_method, order_items(quantity, product_name)")
    .in("id", ids);
  if (error) return new NextResponse(error.message, { status: 500 });
  const byId = new Map(((data || []) as Row[]).map((r) => [r.id, r]));
  const rows = ids.map((id) => byId.get(id)).filter((r): r is Row => Boolean(r));
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const k = courierName(r.tracking_number ? r.courier : null);
    groups.set(k, [...(groups.get(k) || []), r]);
  }
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" });

  const pages = [...groups.entries()].map(([courier, rs_]) => {
    let pcs = 0, cod = 0;
    const tr = rs_.map((r, i) => {
      const items = r.order_items || [];
      const p = items.reduce((s, it) => s + (it.quantity || 0), 0) || 1;
      const paid = r.payment_method === "bank_transfer";
      const amount = paid ? 0 : Number(r.total) || 0;
      pcs += p; cod += amount;
      return `<tr><td>${i + 1}</td><td class=b>${esc(r.tracking_number || "—")}</td><td>${esc(r.order_number)}</td><td>${esc(title(r.customer_name || ""))}</td><td>${esc(r.phone)}</td><td>${esc(r.postex_city || r.city)}</td><td>${esc(items.map((it) => `${it.quantity}x ${short(it.product_name)}`).join(", "))}</td><td class=n>${p}</td><td class=n>${rs(amount)}${paid ? " (paid)" : ""}</td></tr>`;
    }).join("");
    return `<section><header><div><h1>Homiqo — Load Sheet</h1><p>House no. 114 C Palm City, near purana Kahna Kabarstan, Lahore · 0308 5699469</p></div><div class=r><h2>${esc(courier)}</h2><p>Date: ${esc(date)}</p></div></header>
<div class=sum><span>Parcels: <b>${rs_.length}</b></span><span>Pieces: <b>${pcs}</b></span><span>Total COD: <b>Rs ${rs(cod)}</b></span></div>
<table><thead><tr><th>#<th>Tracking no.<th>Order<th>Customer<th>Phone<th>City<th>Item<th class=n>Pcs<th class=n>COD (Rs)</tr></thead><tbody>${tr}</tbody><tfoot><tr><td colspan=7>Total<td class=n>${pcs}<td class=n>${rs(cod)}</tr></tfoot></table>
<div class=sg><div>Parcels received: ________<br><br>Rider name: ____________________<br><br>Rider phone: ____________________</div><div>Pickup date / time: ____________________<br><br>Rider signature: ____________________<br><br>Homiqo signature: ____________________</div></div></section>`;
  }).join("");

  const html = `<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Load sheet ${esc(date)}</title><style>
@page{size:A4;margin:11mm}body{font:11px Arial,sans-serif;margin:0;color:#000}section{break-after:page;padding:8px}section:last-of-type{break-after:auto}
header{display:flex;justify-content:space-between;border-bottom:2px solid #000;padding-bottom:6px}h1{font-size:19px;margin:0}h2{font-size:14px;margin:2px 0}p{margin:3px 0}.r{text-align:right}
.sum{display:flex;gap:28px;font-size:14px;margin:10px 0}table{width:100%;border-collapse:collapse}td,th{border:1px solid #555;padding:6px 5px;text-align:left}th{background:#e8e8e8}.n{text-align:right}.b{font-weight:bold;white-space:nowrap}
tfoot td{font-weight:bold;background:#f3f3f3}tr{break-inside:avoid}.sg{display:flex;justify-content:space-between;margin-top:26px;font-size:12px}
.bar{position:sticky;top:0;background:#fff;padding:8px;border-bottom:1px solid #ddd;display:flex;gap:10px;align-items:center}.bar button{font:600 13px Arial;padding:8px 16px;background:#111;color:#fff;border:0;cursor:pointer}
@media print{.bar{display:none}section{padding:0}}</style></head><body>
<div class=bar><button onclick="print()">Print / Save as PDF</button><span>${rows.length} order${rows.length === 1 ? "" : "s"} · one page per courier</span></div>${pages}</body></html>`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
