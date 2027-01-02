"use client";
import { useEffect, useState } from "react";

/** pct: 5 (Meta offer) or 10 (cart / exit offer). direct: cart / exit offers apply without the "reach checkout" claim step. */
export type FlashOfferState = { id: string; expires_at: string; claimed?: boolean; pct?: number; direct?: boolean; source?: string } | null;
const KEY = "hq.flash";
const EVT = "hq-flash";

export function readFlash(): FlashOfferState {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null") as (FlashOfferState & { used?: boolean }) | null;
    return v && !v.used ? { id: v.id, expires_at: v.expires_at, claimed: Boolean(v.claimed), pct: v.pct ?? 5, direct: Boolean(v.direct), source: v.source } : null;
  } catch {
    return null;
  }
}
export function writeFlash(v: (FlashOfferState & { used?: boolean }) | null) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
    window.dispatchEvent(new Event(EVT));
  } catch {}
}
/** After an order the offer is spent (kept so a returning visitor doesn't get a new one). */
export const markFlashUsed = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    if (raw) writeFlash({ ...raw, used: true });
  } catch {}
};
export const hadFlash = () => {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return true;
  }
};

/** Current offer + seconds left (ticks every second). Null when none or expired. */
export function useFlashOffer() {
  const [offer, setOffer] = useState<FlashOfferState>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const load = () => setOffer(readFlash());
    load();
    window.addEventListener(EVT, load);
    window.addEventListener("storage", load);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.removeEventListener(EVT, load);
      window.removeEventListener("storage", load);
      clearInterval(t);
    };
  }, []);
  const msLeft = offer ? new Date(offer.expires_at).getTime() - now : 0;
  return msLeft > 0 ? { offer: offer!, msLeft } : { offer: null, msLeft: 0 };
}

export const mmss = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** Called when the visitor opens checkout: locks the offer in if they got there within the 2 minutes. */
export async function claimFlash(): Promise<FlashOfferState> {
  const cur = readFlash();
  if (!cur || cur.claimed || cur.direct) return cur;
  try {
    // straight to the database (no Vercel function — saves the free plan's CPU hours)
    const { createClient } = await import("@/lib/supabase/client");
    const { data: d } = await createClient().rpc("claim_flash_offer", { p_id: cur.id });
    if (d?.ok) {
      const next = { ...cur, expires_at: d.expires_at as string, claimed: true };
      writeFlash(next);
      return next;
    }
    writeFlash({ ...cur, used: true }); // too late — the offer is gone
  } catch {}
  return null;
}

/** The discount counts now: a claimed Meta offer, or a running cart / exit offer. */
export const offerActive = (o: FlashOfferState) => Boolean(o && (o.claimed || o.direct));
export const offerPct = (o: FlashOfferState) => o?.pct ?? 5;

export const OFFER_POPUP_EVENT = "hq:flash-popup"; // same event FlashOfferInit fires for the Meta offer

/**
 * Extra 10% offers (owner, 2 Jan 2027): "cart" when something is added to the cart / Buy now (order within 1 minute),
 * "exit" when the visitor tries to leave (3 minutes). Each at most once per browser, and never while a 10% offer runs.
 */
export async function startOffer(kind: "cart" | "exit"): Promise<boolean> {
  try {
    const onceKey = `hq.offer.${kind}`;
    if (localStorage.getItem(onceKey)) return false;
    const cur = readFlash();
    if (cur && offerPct(cur) >= 10 && new Date(cur.expires_at).getTime() > Date.now()) return false;
    localStorage.setItem(onceKey, "1");
    const { createClient } = await import("@/lib/supabase/client");
    const { data: d } = await createClient().rpc("start_flash_offer", { p_source: kind });
    if (!d?.id) return false;
    writeFlash({ id: d.id, expires_at: d.expires_at, claimed: false, pct: Number(d.pct) || 10, direct: true, source: kind });
    return true;
  } catch {
    return false;
  }
}
