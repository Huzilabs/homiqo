import type { Metadata } from "next";
import { redirect } from "next/navigation";
import PartnerNav from "./PartnerNav";
import { partnerSession } from "@/lib/partner";
import { supabaseConfigured } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "Partner", template: "%s · Partner" }, robots: { index: false, follow: false } };

export default async function PartnerLayout({ children }: { children: React.ReactNode }) {
  if (!supabaseConfigured) return <div className="p-10">Supabase is not configured.</div>;
  const { user, me } = await partnerSession();
  if (!user) redirect("/admin/login?next=/partner");
  if (!me) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-xl font-bold">No access</h1>
        <p className="max-w-md text-sm text-gray-600">{user.email} has no partner access.</p>
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-gray-50">
      <PartnerNav category={me.category} email={user.email || ""} isAdmin={me.role === "admin"} />
      <div className="mx-auto max-w-6xl p-4 pb-16 sm:p-6">{children}</div>
    </div>
  );
}
