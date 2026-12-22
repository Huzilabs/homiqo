"use client";
import { useRouter } from "next/navigation";
import { announceConfirmed } from "@/lib/confirm-event";
import { useEffect, useState } from "react";
import { LoaderCircle, PackageCheck, Printer, RefreshCw, Truck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Order } from "@/lib/types";
import CityPicker from "./CityPicker";
import { isApiCourier, isFaisalabad, isLahore, runzoZone } from "@/lib/courier";
import { syncCouriers } from "@/lib/courier-sync";

const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" }) : "—");

export default function PostExPanel({ order, suggestedCity }: { order: Order; suggestedCity: string | null }) {
  const router = useRouter();
  const booked = isApiCourier(order.courier) && Boolean(order.tracking_number);
  const [city, setCity] = useState(order.postex_city || suggestedCity || "");
  const [cities, setCities] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const [notify, setNotify] = useState(true);
  const [forceRc, setForceRc] = useState(false);

  useEffect(() => {
    if (booked) return;
    createClient()
      .from("runcourier_vendor_cities") // Leopards only (no Trax / TCS fallback)
      .select("name")
      .eq("vendor", "leopard")
      .eq("active", true)
      .order("name")
      .then(({ data }) => setCities((data || []).map((c) => c.name)));
  }, [booked]);

  // Lahore inside Runzo's area → Runzo; everywhere else (and Lahore beyond it) → Run Courier (Leopard first).
  const lahore = isLahore(city || order.city);
  const fsd = isFaisalabad(city || order.city);
  const inZone = runzoZone(city || order.city, order.address, order.geo_lat, order.geo_lng);
  const courier = booked ? order.courier! : inZone && !forceRc ? "Runzo" : "Run Courier";
  const runzo = courier === "Runzo";
  const rc = courier === "Run Courier";
  const rcInfo = (order.postex_history || {}) as { vendor?: string; thirdparty_name?: string; order?: { delivery_charges?: string } };
  const rcVendor = rcInfo.vendor || rcInfo.thirdparty_name || "";
  const cityKey = (c: string) => c.toUpperCase().replace(/[^A-Z]/g, "");
  const cityValid = cities.length === 0 || runzo || cities.some((c) => cityKey(c) === cityKey(city));

  async function call(action: "book" | "preview") {
    setBusy(action);
    setMsg(null);
    const res = await fetch(`/api/admin/orders/${order.id}/postex`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, city, notify, courier: forceRc ? "Run Courier" : undefined }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (action === "preview") {
      if (res.ok) setPreview(data.payload);
      else setMsg({ ok: false, text: data.error || "Preview failed" });
      return;
    }
    if (!res.ok || !data.ok) return setMsg({ ok: false, text: data.error || "Booking failed" });
    setMsg({ ok: true, text: `Booked on ${data.courier || courier} · ${data.tracking_number}${data.emailed ? " · customer emailed ✉️" : ""}` });
    if (order.status !== "confirmed") announceConfirmed(order.id);
    router.refresh();
  }

  async function sync() {
    setBusy("sync");
    setMsg(null);
    const data = await syncCouriers();
    setBusy(null);
    if (data.error) return setMsg({ ok: false, text: data.error });
    setMsg({ ok: true, text: `Synced ${data.checked} shipment${data.checked === 1 ? "" : "s"} · ${data.updated} updated` });
    router.refresh();
  }

  const history = order.postex_history?.transactionStatusHistory || [];

  return (
    <div className="card space-y-4 p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-bold"><Truck className="h-5 w-5 text-brand-600" /> {runzo ? `Runzo · ${(booked && order.postex_city) || (fsd ? "Faisalabad" : "Lahore")}` : rc ? `Run Courier${booked && rcVendor ? ` · ${rcVendor}` : ""}` : courier}</h2>
        {booked && (
          <span className="badge bg-sky-50 text-sky-800 ring-sky-600/20">{order.postex_status || "Booked"}</span>
        )}
      </div>

      {booked ? (
        <>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-gray-500">Tracking #</dt><dd className="font-mono font-semibold">{order.tracking_number}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-gray-500">{runzo ? "City" : `${courier} city`}</dt><dd>{order.postex_city || "—"}</dd></div>
            {rc && rcInfo.order?.delivery_charges && <div className="flex justify-between gap-3"><dt className="text-gray-500">Delivery charges</dt><dd>Rs {rcInfo.order.delivery_charges}</dd></div>}
            <div className="flex justify-between gap-3"><dt className="text-gray-500">Last synced</dt><dd>{fmt(order.postex_synced_at)}</dd></div>
          </dl>
          {history.length > 0 && (
            <ol className="space-y-2 border-l-2 border-gray-100 pl-4 text-sm">
              {history.map((h, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[23px] top-1.5 h-2.5 w-2.5 rounded-full bg-sky-500" />
                  <p className="font-medium">{h.transactionStatusMessage}</p>
                  {h.updatedAt && <p className="text-xs text-gray-500">{fmt(h.updatedAt)}</p>}
                </li>
              ))}
            </ol>
          )}
          <div className="grid grid-cols-2 gap-2">
            <a href={`/api/admin/orders/${order.id}/airway-bill`} target="_blank" rel="noopener noreferrer" className="btn-secondary px-3 py-2.5 text-[11px]">
              <Printer className="h-4 w-4" /> Airway bill
            </a>
            <button onClick={sync} disabled={!!busy} className="btn-secondary px-3 py-2.5 text-[11px]">
              {busy === "sync" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Sync now
            </button>
          </div>
          {order.replacement_tracking && (
            <div className="border border-amber-300 bg-amber-50 p-3 text-sm">
              <p className="font-semibold text-amber-800">🔁 Replacement shipment</p>
              <p className="mt-0.5 font-mono text-xs">{order.replacement_tracking}</p>
              <p className="mt-1 text-xs text-amber-800">Rider delivers the new item and collects the old one back · Rs 0</p>
              <a href={`/api/admin/orders/${order.id}/airway-bill?replacement=1`} target="_blank" rel="noopener noreferrer" className="btn-secondary mt-2 w-full px-3 py-2 text-[11px]">
                <Printer className="h-4 w-4" /> Replacement airway bill
              </a>
            </div>
          )}
          {runzo && (order.postex_history as { tracking_url?: string } | null)?.tracking_url && (
            <a href={(order.postex_history as { tracking_url: string }).tracking_url} target="_blank" rel="noopener noreferrer" className="block text-xs font-medium text-brand-700 hover:underline">Open Runzo tracking page →</a>
          )}
          <p className="text-xs text-gray-500">Status updates from {courier} are pulled automatically every 15 minutes. Cancelling this order here also cancels it on {courier}{runzo ? " (only before the rider picks it up)" : ""}.</p>
        </>
      ) : order.status === "cancelled" ? (
        <p className="text-sm text-gray-500">This order is cancelled.</p>
      ) : (
        <>
          <p className="text-sm text-gray-600">After confirming with the customer by phone, approve the order to create the {courier} shipment automatically.</p>
          {rc && <p className="rounded-md bg-sky-50 p-2.5 text-xs text-sky-900 ring-1 ring-sky-200">Booked on <b>Run Courier</b>, overnight with <b>Leopards</b> (~Rs 159).</p>}
          {runzo && <p className="rounded-md bg-lime-50 p-2.5 text-xs text-lime-900 ring-1 ring-lime-200">{fsd ? "Faisalabad" : "Lahore"} order → booked on <b>Runzo</b> (overnight, ~Rs 144). Printing the airway bill marks it ready for the rider.</p>}
          {lahore && !inZone && <p className="rounded-md bg-amber-50 p-2.5 text-xs text-amber-900 ring-1 ring-amber-200">Lahore, but <b>beyond Runzo&apos;s area</b> (past Kala Shah Kaku, Shahdara, Batapur, Rashid Latif, Bahria Town / Orchard) → Run Courier.</p>}
          {fsd && !inZone && <p className="rounded-md bg-amber-50 p-2.5 text-xs text-amber-900 ring-1 ring-amber-200">Faisalabad, but <b>beyond Runzo&apos;s area</b> (or a village it hasn&apos;t confirmed) → Run Courier.</p>}
          {(lahore || fsd) && inZone && (
            <button type="button" onClick={() => setForceRc((v) => !v)} className="text-xs font-medium text-brand-700 underline-offset-4 hover:underline">
              {forceRc ? "← Back to Runzo" : "Outside Runzo's area? Send with Run Courier instead"}
            </button>
          )}
          <div>
            <label className="label" htmlFor="postex-city">{runzo ? "Delivery city" : "Courier delivery city"}</label>
            <CityPicker value={city} onChange={setCity} cities={cities} hint={order.city} />
            <p className={`mt-1 text-xs ${cityValid && city ? "text-emerald-700" : "text-amber-700"}`}>
              {!city ? `Customer typed “${order.city}” — choose the matching city.` : cityValid ? "✓ Delivered here" : "Not on Leopards’ list — pick the nearest Leopards city"}
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="h-4 w-4 accent-brand-600" />
            Email the customer an order confirmation
          </label>
          <button onClick={() => call("book")} disabled={!!busy || !city || !cityValid} className="btn-primary w-full">
            {busy === "book" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <PackageCheck className="h-4 w-4" />} Confirm &amp; book on {courier}
          </button>
          {courier === "PostEx" && <button onClick={() => call("preview")} disabled={!!busy} className="w-full text-xs font-medium text-gray-500 underline-offset-4 hover:text-gray-900 hover:underline">
            {busy === "preview" ? "Loading…" : "Preview what will be sent to the courier"}
          </button>}
          {preview && (
            <dl className="space-y-1 border border-gray-100 bg-gray-50 p-3 text-xs">
              {Object.entries(preview).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3"><dt className="text-gray-500">{k}</dt><dd className="truncate text-right font-medium">{String(v)}</dd></div>
              ))}
            </dl>
          )}
          {order.postex_error && !msg && <p className="bg-rose-50 p-2.5 text-xs text-rose-700">Last attempt failed: {order.postex_error}</p>}
        </>
      )}
      {msg && <p className={`p-2.5 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{msg.text}</p>}
    </div>
  );
}
