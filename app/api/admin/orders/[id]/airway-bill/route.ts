import { NextResponse } from "next/server";
import { adminClient } from "@/lib/admin-auth";
import { runzoLabelsFor, runzoMarkReady } from "@/lib/runzo-label";

/** Streams the PostEx airway bill (shipping label) PDF for printing. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await adminClient();
  if (!supabase) return new NextResponse("Not allowed", { status: 403 });
  const replacement = new URL(req.url).searchParams.get("replacement") === "1";
  const { data: o } = await supabase.from("orders").select("courier, tracking_number").eq("id", id).maybeSingle();
  // Run Courier (Trax / Leopard / TCS): their own airway bill page
  if (o?.courier === "Run Courier" && !replacement) return NextResponse.redirect(new URL(`/api/admin/orders/runcourier-airway?ids=${id}`, req.url));
  if (o?.courier === "Runzo" && o.tracking_number && !replacement) {
    try {
      const made = await runzoLabelsFor(supabase, [id]);
      if (!made) return new NextResponse("Runzo label not available", { status: 400 });
      const { data: key } = await supabase.rpc("runzo_api_key");
      if (key) await runzoMarkReady(String(key), made.trackingNos);
      return new NextResponse(Buffer.from(made.pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="runzo-${o.tracking_number}.pdf"` } });
    } catch (e) {
      return new NextResponse(String((e as Error).message), { status: 400 });
    }
  }
  const { data, error } = replacement
    ? await supabase.rpc("postex_airway_bill", { p_order_id: id, p_replacement: true })
    : await supabase.rpc("postex_airway_bill", { p_order_id: id });
  if (error || !data) return new NextResponse(error?.message || "Airway bill not available", { status: 400 });
  return new NextResponse(Buffer.from(String(data), "base64"), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="airway-bill-${id.slice(0, 8)}.pdf"` },
  });
}
