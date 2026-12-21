import { after } from "next/server";
import { refreshStoreIfLowStock } from "@/lib/store-refresh";
import { createClient } from "@/lib/supabase/server";
import { sendNewOrderAlert, sendOrderEmail } from "@/lib/email";
import type { TrackedOrder } from "@/lib/types";

/**
 * Places an order through public.place_order() and, after the response is sent, emails the customer
 * ("received") and the store owners (new-order alert). Used by checkout and by the chat assistant.
 */
export async function placeOrderAndNotify(customer: Record<string, string>, items: { product_id: string; quantity: number }[]) {
  const email = String(customer.email || "").trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Please enter a valid email address, or leave it empty" } as const;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("place_order", { customer, items });
  if (error || !data) return { error: error?.message || "Could not place your order" } as const;

  const { order_number, total, duplicate } = data as { order_number: string; total: number; duplicate?: boolean };
  // same order placed again (Back button + pre-filled form): place_order returned the existing order — no new emails
  if (duplicate) return { order_number, total: Number(total), duplicate: true } as const;
  // Rebuild the cached store only when a product of this order drops to low stock ("Only X left").
  // Rebuilding every store page after every order burned Vercel CPU (free plan: 4 h/month for the whole account).
  await refreshStoreIfLowStock(supabase, null, items.map((i) => i.product_id).filter(Boolean));

  after(async () => {
    const { data: details } = await supabase.rpc("track_order", { p_order_number: order_number, p_phone: customer.phone });
    if (!details) return;
    const o = details as TrackedOrder;
    const emailOrder = { ...o, email: email || null, phone: customer.phone, address: customer.address, postal_code: customer.postal_code || null };
    await Promise.all([sendOrderEmail("received", emailOrder), sendNewOrderAlert(emailOrder)]);
  });

  return { order_number, total: Number(total) } as const;
}
