import "server-only";
import { createClient } from "./supabase/server";

export type PartnerMe = { role: "partner" | "admin"; category: string; name: string | null };

/** The signed-in partner (or admin viewing the partner portal), or null. */
export async function partnerSession() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { supabase, user: null, me: null };
  const { data } = await supabase.rpc("partner_me");
  return { supabase, user: auth.user, me: (data as PartnerMe | null) ?? null };
}
