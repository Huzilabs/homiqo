"use client";
import Link from "@/components/admin/AdminLink";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ChartColumn, LogOut, ShoppingCart, UserRoundX } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { STORE } from "@/lib/config";

const links = [
  { href: "/partner", label: "Overview", icon: ChartColumn },
  { href: "/partner/orders", label: "Orders", icon: ShoppingCart },
  { href: "/partner/abandoned", label: "Abandoned", icon: UserRoundX },
];

export default function PartnerNav({ category, email, isAdmin }: { category: string; email: string; isAdmin: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const signOut = async () => {
    await createClient().auth.signOut();
    router.replace("/admin/login?next=/partner");
    router.refresh();
  };
  return (
    <header className="sticky top-0 z-30 bg-ink text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <p className="font-extrabold">
          {STORE.name} <span className="text-brand-400">{category}</span>
        </p>
        <nav className="order-3 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
          {links.map(({ href, label, icon: Icon }) => {
            const active = href === "/partner" ? pathname === "/partner" : pathname.startsWith(href);
            return (
              <Link key={href} href={href} className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${active ? "bg-brand-600" : "text-gray-300 hover:bg-white/10"}`}>
                <Icon className="h-4 w-4" /> {label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2 text-xs text-gray-400">
          {isAdmin ? (
            <Link href="/admin" className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-gray-300 hover:bg-white/10"><ArrowLeft className="h-4 w-4" /> Admin</Link>
          ) : (
            <span className="hidden truncate sm:inline">{email}</span>
          )}
          <button onClick={signOut} aria-label="Sign out" className="rounded-lg p-1.5 text-gray-300 hover:bg-white/10"><LogOut className="h-4 w-4" /></button>
        </div>
      </div>
    </header>
  );
}
