export const STORE = {
  name: process.env.NEXT_PUBLIC_STORE_NAME || "Homiqo",
  tagline: "Smart kitchen & home essentials, delivered to your door",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://www.homiqoofficial.site",
  phone: process.env.NEXT_PUBLIC_CONTACT_PHONE || "+92 305 4471454",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "",
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP || "923054471454",
  instagram: process.env.NEXT_PUBLIC_INSTAGRAM_URL || "https://www.instagram.com/homiqo.offical/",
  facebook: process.env.NEXT_PUBLIC_FACEBOOK_URL || "https://www.facebook.com/profile.php?id=61595336193707",
  tiktok: process.env.NEXT_PUBLIC_TIKTOK_URL || "",
  currency: "PKR",
};

// Free delivery all over Pakistan — except orders with ONLY skincare items: Rs 250 (owner, 11 Dec 2026).
// Any home/kitchen/health product in the same order makes it free. Keep in sync with public.place_order().
export const PAID_DELIVERY_CATEGORY = "Skincare";
export const SKINCARE_DELIVERY_FEE = 250;
export const SHIPPING_FEE = SKINCARE_DELIVERY_FEE;
export const FREE_SHIPPING_THRESHOLD = 0;
export const FREE_DELIVERY_MIN_ITEMS = 1;
/** Does this product ship free on its own? */
export const freeDelivery = (category?: string | null) => category !== PAID_DELIVERY_CATEGORY;
/** Delivery fee for an order, from the categories of its items. */
export const shippingFor = (categories: (string | null | undefined)[]) =>
  categories.length > 0 && categories.every((c) => !freeDelivery(c)) ? SKINCARE_DELIVERY_FEE : 0;

/** Bank transfer (prepaid) — 5% off the products (delivery charged as normal). Keep in sync with public.place_order(). */
export const BANK = {
  bank: "HBL",
  title: "AMIR SOHAIL",
  account: "13507900474503",
  iban: "PK03HABB0013507900474503",
  branch: "",
  whatsapp: "923054471454", // payment screenshots go here
  whatsappDisplay: "+92 305 4471454",
  discountPct: 5,
};
/** Meta-ad visitor offer: reach checkout within 2 minutes of arriving → extra 5% off, locked in for 30 minutes to finish the order.
 *  Keep in sync with start_flash_offer() / claim_flash_offer() / place_order(). */
export const FLASH_OFFER = { reachMinutes: 2, completeMinutes: 30, pct: 5 };
/** Extra 10% for visitors who add to cart and order within 1 minute, and for visitors who try to leave (3 minutes).
 *  Once per browser each; set in start_flash_offer() (supabase/cart_exit_offer.sql). */
export const CART_OFFER = { pct: 10, seconds: 60 };
export const EXIT_OFFER = { pct: 10, minutes: 3 };
export const flashDiscount = (subtotal: number, pct: number = FLASH_OFFER.pct) => Math.round(subtotal * pct / 100);

export const bankDiscount = (subtotal: number) => Math.round(subtotal * BANK.discountPct / 100);

/**
 * Multi-buy saving for one product line. Every 4 units cost `bundle4_price` when set ("Buy 3 + 1 FREE", e.g. toothbrush
 * 4 for Rs 4,500); the units left over get Rs `bundle_save` off per pair. Keep in sync with public.place_order()
 * (supabase/bundle4_deal.sql).
 */
export function bundleLine(price: number, qty: number, bundleSave?: number | null, bundle4Price?: number | null) {
  const save2 = Number(bundleSave || 0);
  const save4 = Number(bundle4Price || 0) > 0 ? Math.max(4 * Number(price) - Number(bundle4Price), 0) : 0;
  if (save4 > 0) return Math.floor(qty / 4) * save4 + Math.floor((qty % 4) / 2) * save2;
  return Math.floor(qty / 2) * save2;
}

/** Bundle saving for a list of lines. Keep in sync with public.place_order(). */
export const bundleDiscount = (items: { price: number; quantity: number; bundle_save?: number; bundle4_price?: number | null }[]) =>
  items.reduce((s, i) => s + bundleLine(i.price, i.quantity, i.bundle_save, i.bundle4_price), 0);

export type ComboDef = { id: string; price: number; components: string[] };

/**
 * Combo + buy-2 savings for a cart. Mirrors public.place_order(): components bought separately get the combo price
 * first; buy-2 savings apply to the units left over.
 */
export function cartSavings(
  items: { product_id: string; price: number; quantity: number; bundle_save?: number; bundle4_price?: number | null }[],
  combos: ComboDef[],
) {
  const qty = new Map(items.map((i) => [i.product_id, i.quantity]));
  const price = new Map(items.map((i) => [i.product_id, Number(i.price)]));
  let combo = 0;
  for (const c of combos) {
    if (!c.components.length || c.components.some((id) => !price.has(id))) continue;
    const n = Math.min(...c.components.map((id) => qty.get(id) || 0));
    const parts = c.components.reduce((s, id) => s + (price.get(id) || 0), 0);
    if (n > 0 && parts > c.price) {
      combo += n * (parts - c.price);
      c.components.forEach((id) => qty.set(id, (qty.get(id) || 0) - n));
    }
  }
  const bundle = items.reduce((s, i) => s + bundleLine(i.price, qty.get(i.product_id) || 0, i.bundle_save, i.bundle4_price), 0);
  return { combo, bundle };
}

export const MEDIA_BUCKET = "product-media";

export const ORDER_STATUSES = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"] as const;

/** Optional link to a short video / voice note about delivery (rider rules). Set NEXT_PUBLIC_DELIVERY_GUIDE_URL or edit here. */
export const DELIVERY_GUIDE_URL = process.env.NEXT_PUBLIC_DELIVERY_GUIDE_URL || "";

/** Customers can order even when stock is 0 (backorders). Stock then goes below zero = units owed. */
export const ALLOW_BACKORDER = true;
/** Can this product be ordered right now? */
export const orderable = (p: { stock: number }) => ALLOW_BACKORDER || p.stock > 0;
/** Units to show as "left" (never shown when 0 or below). */
export const visibleStock = (stock: number) => (stock > 0 ? stock : null);
