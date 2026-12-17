"use client";
import { MapPin } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { locationRequestMessage, waTo } from "@/lib/delivery-guide";

/** Opens WhatsApp with a ready "please share your location" message (link → order page → one-tap share). */
export default function AskLocationButton({ order, compact = false }: { order: { id: string; status: string; customer_name: string; order_number: string; phone: string }; compact?: boolean }) {
  const href = `https://wa.me/${waTo(order.phone)}?text=${encodeURIComponent(locationRequestMessage(order))}`;
  // note it on the order's history (best effort, the WhatsApp link opens either way)
  const log = () => {
    createClient().from("order_events").insert({ order_id: order.id, status: order.status, note: "Asked the customer for their location on WhatsApp" }).then(() => {}, () => {});
  };
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={log}
      className={compact
        ? "mt-1 inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700 hover:underline"
        : "inline-flex items-center gap-1 border border-emerald-600/40 bg-emerald-50 px-2.5 py-1 text-sm font-medium text-emerald-800 hover:underline"}>
      <MapPin className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} /> Ask for location{compact ? "" : " on WhatsApp"}
    </a>
  );
}
