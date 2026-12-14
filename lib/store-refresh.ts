import { revalidateTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PRODUCTS_TAG } from "@/lib/products";

/** Stock at or below this shows "Only X left" on the store, so the cached pages must update. */
const LOW_STOCK = 5;

/**
 * Rebuild the cached storefront after an order changed stock, but only when it matters on the store:
 * a product of this order is now at/below LOW_STOCK. Backorders are allowed and most products have plenty
 * of stock, so rebuilding every page on every order change only burned Vercel's Fast Origin Transfer quota.
 * Pass `productIds` when the order may already be gone (delete).
 */
export async function refreshStoreIfLowStock(supabase: SupabaseClient, orderId: string | null, productIds?: string[]) {
  let ids = productIds || [];
  if (!ids.length && orderId) {
    const { data } = await supabase.from("order_items").select("product_id").eq("order_id", orderId);
    ids = (data || []).map((r: { product_id: string | null }) => r.product_id).filter((x): x is string => Boolean(x));
  }
  if (!ids.length) return;
  const { data: low } = await supabase.from("products").select("id").in("id", ids).lte("stock", LOW_STOCK).limit(1);
  if (low?.length) revalidateTag(PRODUCTS_TAG);
}
