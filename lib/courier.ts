/** Couriers booked through their API from the admin: PostEx (all Pakistan) and Runzo (Lahore, overnight). */
export const isApiCourier = (c?: string | null) => c === "PostEx" || c === "Runzo";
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
