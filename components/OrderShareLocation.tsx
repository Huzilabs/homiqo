"use client";
import { useState } from "react";
import ShareLocation, { type GeoFix } from "@/components/ShareLocation";
import { createClient } from "@/lib/supabase/client";

/**
 * Order page box: the customer shares their location for the rider (link we send on WhatsApp, or after ordering).
 * Saved straight on the order by rpc customer_share_location (checks the phone), no Vercel route.
 */
export default function OrderShareLocation({ orderNumber, phone, highlight }: { orderNumber: string; phone: string; highlight?: boolean }) {
  const [saved, setSaved] = useState<"idle" | "saving" | "ok" | "fail">("idle");
  const save = async (fix: GeoFix | null) => {
    if (!fix) return;
    setSaved("saving");
    const { data, error } = await createClient().rpc("customer_share_location", {
      p_order_number: orderNumber, p_phone: phone, p_lat: fix.lat, p_lng: fix.lng, p_accuracy: fix.accuracy,
    });
    setSaved(!error && (data as { ok?: boolean } | null)?.ok ? "ok" : "fail");
  };
  return (
    <div className={`mx-auto mt-8 max-w-xl border p-4 ${highlight ? "border-2 border-accent-600 bg-accent-50" : "border-ink/10 bg-white"}`}>
      <p className="font-semibold text-ink">📍 Rider ke liye apni location bhejein</p>
      <p className="mt-1 text-sm text-ink/65">Is se rider aap ke ghar tak asaani se pohanch jata hai aur parcel jaldi milta hai.</p>
      {saved === "ok" ? (
        <p className="mt-3 text-sm font-semibold text-leaf-600" role="status">✅ Shukriya! Aap ki location order ke saath save ho gayi.</p>
      ) : (
        <>
          <div className="mt-2 text-[15px]"><ShareLocation onFix={save} /></div>
          {saved === "saving" && <p className="mt-1 text-xs text-ink/55">Save ho rahi hai…</p>}
          {saved === "fail" && <p className="mt-1 text-xs text-rose-700">Save nahi ho saki — WhatsApp par location pin bhej dein.</p>}
        </>
      )}
    </div>
  );
}
