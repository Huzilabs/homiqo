"use client";

/**
 * Refresh the cached storefront after an admin change (products, reviews).
 * Called twice: now, and again 75 s later. On Cloudflare the cache lives in KV, which can take up to a minute to see
 * a revalidation, so a page rebuilt right after the first call may still bake in the OLD product data
 * (2 Jan 2027: a deleted toothbrush video kept showing). The second call rebuilds it once KV has caught up.
 */
let later: ReturnType<typeof setTimeout> | null = null;
const call = () => fetch("/api/revalidate", { method: "POST" }).catch(() => undefined);

export function refreshStore() {
  if (later) clearTimeout(later);
  later = setTimeout(() => { later = null; void call(); }, 75_000);
  return call();
}
