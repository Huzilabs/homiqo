/** Couriers booked through their API from the admin: Run Courier (Trax, all Pakistan — new bookings since 7 Dec 2026),
 *  Runzo (Lahore, overnight) and PostEx (old parcels only, still synced). */
export const isApiCourier = (c?: string | null) => c === "Run Courier" || c === "PostEx" || c === "Runzo";
/** Lahore orders are booked on Runzo — keep in sync with public.is_lahore() in the database. */
export const isLahore = (city?: string | null) => /^(lahore|lhr)\b/i.test((city || "").trim());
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

/** Run Courier label PDF saved at booking time (postex_history.label_pdf, a signed public URL). Null for parcels booked by hand on the portal. Server only. */
export async function runCourierLabel(history: unknown): Promise<Uint8Array | null> {
  const url = (history as { label_pdf?: string } | null)?.label_pdf;
  if (!url || !/^https:\/\/([a-z0-9-]+\.)*runcourier\.com\//i.test(url)) return null;
  try {
    const res = await fetch(url, { cache: "no-store" });
    const bytes = new Uint8Array(await res.arrayBuffer());
    return res.ok && String.fromCharCode(...bytes.slice(0, 4)) === "%PDF" ? bytes : null;
  } catch {
    return null;
  }
}
