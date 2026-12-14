import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { PRODUCTS_TAG, supabaseConfigured } from "./products";
import { STORE } from "./config";

export interface Review {
  id: string;
  product_id: string;
  name: string;
  city: string | null;
  rating: number;
  comment: string;
  verified: boolean;
  photo_url?: string | null;
  created_at: string;
}

export const REVIEWS_TAG = "reviews";

/** All approved reviews, cached across requests; refreshed when an admin approves/rejects (revalidateTag). */
const getAllApproved = unstable_cache(
  async (): Promise<Review[]> => {
    if (!supabaseConfigured) return [];
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const { data, error } = await sb
      .from("reviews")
      .select("id, product_id, name, city, rating, comment, verified, photo_url, created_at")
      .eq("status", "approved")
      .order("created_at", { ascending: false });
    if (error) throw new Error(`reviews: ${error.message}`);
    return (data as Review[]) || [];
  },
  ["reviews-v2"],
  { tags: [REVIEWS_TAG, PRODUCTS_TAG], revalidate: 10800 },
);

export async function getProductReviews(productId: string) {
  const all = await getAllApproved().catch(() => [] as Review[]);
  const reviews = all.filter((r) => r.product_id === productId);
  const count = reviews.length;
  const average = count ? reviews.reduce((s, r) => s + r.rating, 0) / count : 0;
  return { reviews, count, average: Math.round(average * 10) / 10 };
}

/** Star rating per product (product id → average & count) for product grids. */
export async function getReviewSummaries() {
  const all = await getAllApproved().catch(() => [] as Review[]);
  const out: Record<string, { average: number; count: number }> = {};
  for (const r of all) {
    const s = (out[r.product_id] ||= { average: 0, count: 0 });
    s.average = (s.average * s.count + r.rating) / (s.count + 1);
    s.count++;
  }
  for (const k in out) out[k].average = Math.round(out[k].average * 10) / 10;
  return out;
}

/** All approved reviews: how many and the average star rating. */
export async function getReviewStats() {
  const all = await getAllApproved().catch(() => [] as Review[]);
  const count = all.length;
  const average = count ? Math.round((all.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 0;
  return { count, average };
}

/** Review link sent to customers after delivery */
export const reviewLink = (orderNumber: string, phone: string) =>
  `${STORE.siteUrl.replace(/\/$/, "")}/review/${encodeURIComponent(orderNumber)}?phone=${encodeURIComponent(phone)}`;

/** Latest approved reviews with a written comment (home page strip). */
export async function getLatestReviews(n = 8) {
  const all = await getAllApproved().catch(() => [] as Review[]);
  return all.filter((r) => (r.comment || "").trim().length >= 8).slice(0, n);
}
