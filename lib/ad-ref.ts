"use client";
/**
 * Remembers which Meta ad brought the visitor (for 7 days) (the WhatsApp message no longer shows it: owner, 30 Dec 2026).
 * Meta fills these from the ad's URL parameters: hq_as={{adset.id}}, utm_adset={{adset.name}}, utm_campaign={{campaign.name}}.
 */
const KEY = "hq.adref";
const TTL = 7 * 864e5;
type AdRef = { as?: string; an?: string; c?: string; t: number };

export function captureAdRef() {
  try {
    const q = new URLSearchParams(location.search);
    const as = (q.get("hq_as") || q.get("adset_id") || "").replace(/[^0-9]/g, "").slice(0, 25);
    const an = (q.get("utm_adset") || "").slice(0, 80);
    const c = (q.get("utm_campaign") || "").slice(0, 60);
    const fromAd = as || ((an || c) && (q.get("fbclid") || /facebook|instagram|fb|ig/i.test(q.get("utm_source") || "")));
    if (fromAd) localStorage.setItem(KEY, JSON.stringify({ as: as || undefined, an: an || undefined, c: c || undefined, t: Date.now() } satisfies AdRef));
  } catch {}
}
