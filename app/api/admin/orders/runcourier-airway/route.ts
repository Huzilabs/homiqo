import { NextResponse } from "next/server";
import { adminClient } from "@/lib/admin-auth";
import { runCourierAirwayPage, runCourierId } from "@/lib/courier";

export const maxDuration = 60;

/** Run Courier airway bills (Trax / Leopard / TCS) as one printable page: /api/admin/orders/runcourier-airway?ids=a,b&others=c,d
 *  `others` = selected orders on other couriers — linked as a separate PDF (absolute URL: the page has <base href> = Run Courier portal). */
export async function GET(req: Request) {
  const supabase = await adminClient();
  if (!supabase) return new NextResponse("Not allowed", { status: 403 });
  const url = new URL(req.url);
  const ids = (url.searchParams.get("ids") || "").split(",").filter(Boolean).slice(0, 80);
  const others = (url.searchParams.get("others") || "").split(",").filter(Boolean);
  if (!ids.length) return new NextResponse("No orders selected", { status: 400 });
  const { data: rows } = await supabase.from("orders").select("id, order_number, courier, postex_history").in("id", ids);
  const byId = new Map((rows || []).map((r) => [r.id as string, r]));
  const orders = ids
    .map((id) => byId.get(id))
    .filter((r) => r && r.courier === "Run Courier")
    .map((r) => ({ order_number: r!.order_number as string, rcId: runCourierId(r!.postex_history), invoiceUrl: ((r!.postex_history || {}) as { invoice_link?: string }).invoice_link || null }));
  if (!orders.length) return new NextResponse("None of these orders is booked on Run Courier", { status: 400 });
  const html = await runCourierAirwayPage(
    orders,
    others.length ? { href: `${url.origin}/api/admin/orders/airway-bills?ids=${others.join(",")}&skiprc=1`, text: `+ ${others.length} other courier label${others.length === 1 ? "" : "s"} (PDF)` } : undefined,
  );
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
