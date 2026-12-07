"use client";
import { createClient } from "@/lib/supabase/client";

type SyncResult = { checked?: number; updated?: number };

/**
 * Pull the latest courier statuses now: PostEx (old parcels), Runzo (Lahore) and Run Courier.
 * Runs straight in the database from the browser (the functions check the admin login) —
 * no Vercel function involved. The same functions also run every 15 minutes by pg_cron.
 */
export async function syncCouriers(): Promise<{ checked: number; updated: number; error?: string }> {
  const sb = createClient();
  const results = await Promise.all(["postex_sync", "runzo_sync", "runcourier_sync"].map((fn) => sb.rpc(fn)));
  const failed = results.find((r) => r.error);
  let checked = 0;
  let updated = 0;
  for (const r of results) {
    const d = (r.data || {}) as SyncResult;
    checked += d.checked || 0;
    updated += d.updated || 0;
  }
  return { checked, updated, error: failed && results.every((r) => r.error) ? failed.error!.message : undefined };
}
