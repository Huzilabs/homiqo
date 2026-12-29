import { NextResponse } from "next/server";
import { adminClient } from "@/lib/admin-auth";
import { PDFDocument } from "pdf-lib";
import { airwayBills3PerPage } from "@/lib/airway-layout";
import { runzoLabelsFor, runzoMarkReady } from "@/lib/runzo-label";

export const maxDuration = 60;

/** Several PostEx / Runzo / Run Courier airway bills merged into one PDF: /api/admin/orders/airway-bills?ids=a,b,c */
export async function GET(req: Request) {
  const supabase = await adminClient();
  if (!supabase) return new NextResponse("Not allowed", { status: 403 });
  const replacement = new URL(req.url).searchParams.get("replacement") === "1";
  const ids = (new URL(req.url).searchParams.get("ids") || "").split(",").filter(Boolean).slice(0, 60);
  if (!ids.length) return new NextResponse("No orders selected", { status: 400 });

  // Runzo (Lahore / Faisalabad) parcels: our own labels, one per row at 70% width, 3 per A4 (lib/runzo-label.ts) — appended after the PostEx pages
  const { data: rows } = await supabase.from("orders").select("id, courier, tracking_number").in("id", ids);
  const byId = new Map((rows || []).map((r) => [r.id as string, r as { courier: string | null; tracking_number: string | null }]));
  // Run Courier (Trax / Leopard / TCS) airway bills are HTML pages: show them on one print page, other couriers linked from there as PDF
  const rcIds = replacement ? [] : ids.filter((id) => byId.get(id)?.courier === "Run Courier");
  const rest = ids.filter((id) => !rcIds.includes(id));
  if (rcIds.length && new URL(req.url).searchParams.get("skiprc") !== "1") {
    const to = new URL(`/api/admin/orders/runcourier-airway?ids=${rcIds.join(",")}${rest.length ? `&others=${rest.join(",")}` : ""}`, req.url);
    return NextResponse.redirect(to);
  }
  const runzoIds = replacement ? [] : ids.filter((id) => byId.get(id)?.courier === "Runzo" && byId.get(id)?.tracking_number);
  let runzoPdf: Uint8Array | null = null;
  if (runzoIds.length) {
    const made = await runzoLabelsFor(supabase, runzoIds).catch(() => null);
    if (made) {
      runzoPdf = made.pdf;
      const { data: key } = await supabase.rpc("runzo_api_key");
      if (key) await runzoMarkReady(String(key), made.trackingNos);
    }
  }
  const postexIds = replacement ? ids : ids.filter((id) => !["Runzo", "Run Courier"].includes(byId.get(id)?.courier || ""));
  if (!postexIds.length && !runzoIds.length) return new NextResponse("No airway bills to print here.", { status: 400 });

  // fetch 4 at a time from PostEx, keep the order the admin picked them in
  const pdfs: (Uint8Array | null)[] = new Array(postexIds.length).fill(null);
  const failed: string[] = [];
  for (let i = 0; i < postexIds.length; i += 4) {
    await Promise.all(
      postexIds.slice(i, i + 4).map(async (id, j) => {
        const { data, error } = replacement
          ? await supabase.rpc("postex_airway_bill", { p_order_id: id, p_replacement: true })
          : await supabase.rpc("postex_airway_bill", { p_order_id: id });
        if (error || !data) failed.push(id);
        else pdfs[i + j] = Buffer.from(String(data), "base64");
      }),
    );
  }

  const got = pdfs.filter((p): p is Uint8Array => !!p);
  if (!got.length && !runzoPdf) return new NextResponse("No airway bills available — are these orders booked on Run Courier or Runzo? (Parcels booked by hand on the Run Courier portal print from the portal.)", { status: 400 });
  // 3 labels per A4 page (PostEx gives one per page); Runzo pages (3 per A4, one per row) added after
  let out: Uint8Array = got.length ? await airwayBills3PerPage(got) : new Uint8Array();
  const extra = [runzoPdf].filter((p): p is Uint8Array => !!p);
  if (extra.length) {
    const doc = got.length ? await PDFDocument.load(out) : await PDFDocument.create();
    for (const bytes of extra) {
      const src = await PDFDocument.load(bytes);
      for (const p of await doc.copyPages(src, src.getPageIndices())) doc.addPage(p);
    }
    out = await doc.save();
  }
  return new NextResponse(Buffer.from(out), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="airway-bills-${ids.length}.pdf"`,
      ...(failed.length ? { "X-Missing": String(failed.length) } : {}),
    },
  });
}
