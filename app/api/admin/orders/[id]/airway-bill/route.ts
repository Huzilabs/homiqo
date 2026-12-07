import { NextResponse } from "next/server";
import { adminClient } from "@/lib/admin-auth";
import { runCourierLabel, runzoLabels } from "@/lib/courier";

/** Streams the PostEx airway bill (shipping label) PDF for printing. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await adminClient();
  if (!supabase) return new NextResponse("Not allowed", { status: 403 });
  const replacement = new URL(req.url).searchParams.get("replacement") === "1";
  const { data: o } = await supabase.from("orders").select("courier, tracking_number, postex_history").eq("id", id).maybeSingle();
  if (o?.courier === "Run Courier" && !replacement) {
    const pdf = await runCourierLabel(o.postex_history);
    if (!pdf) return new NextResponse("No label for this parcel — it was booked by hand on the Run Courier portal; print it from there.", { status: 400 });
    return new NextResponse(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="runcourier-${o.tracking_number}.pdf"` } });
  }
  if (o?.courier === "Runzo" && o.tracking_number && !replacement) {
    const { data: key } = await supabase.rpc("runzo_api_key");
    try {
      const pdf = await runzoLabels(String(key), [o.tracking_number]);
      return new NextResponse(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="runzo-${o.tracking_number}.pdf"` } });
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
