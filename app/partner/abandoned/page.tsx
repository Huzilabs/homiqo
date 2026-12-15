import Link from "@/components/admin/AdminLink";
import { partnerSession } from "@/lib/partner";

export const dynamic = "force-dynamic";
export const metadata = { title: "Abandoned checkouts" };

const TABS = [
  { key: "open", label: "Not ordered yet" },
  { key: "contacted", label: "Contacted" },
  { key: "converted", label: "Ordered" },
  { key: "dismissed", label: "Cancelled" },
] as const;
type Lead = { created_at: string; customer_name: string | null; phone: string; city: string | null; status: string; items: { name: string; quantity: number; price: number }[] | null; order_number: string | null };
const rs = (n: number) => "Rs " + Math.round(n || 0).toLocaleString("en-PK");
const when = (iso: string) => new Date(iso).toLocaleString("en-PK", { timeZone: "Asia/Karachi", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function PartnerAbandoned({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: s } = await searchParams;
  const status = TABS.some((t) => t.key === s) ? (s as string) : "open";
  const { supabase } = await partnerSession();
  const { data, error } = await supabase.rpc("partner_leads", { p_status: status });
  const rows = (data || []) as Lead[];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">Abandoned checkouts</h1>
        <p className="text-sm text-gray-500">People who entered their phone number at checkout for these products but didn’t place the order.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link key={t.key} href={`/partner/abandoned?status=${t.key}`} className={`border px-3 py-1.5 text-sm font-medium ${status === t.key ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700"}`}>
            {t.label}
          </Link>
        ))}
      </div>
      {error && <div className="border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Could not load: {error.message}</div>}
      {rows.length === 0 ? (
        <p className="card p-6 text-sm text-gray-500">Nothing here right now.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((l, n) => (
            <li key={n} className="card p-4 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-bold">{l.customer_name || "No name"} <span className="font-normal text-gray-500">· {l.phone}{l.city ? ` · ${l.city}` : ""}</span></p>
                <span className="text-xs text-gray-500">{when(l.created_at)}{l.order_number ? ` · ordered ${l.order_number}` : ""}</span>
              </div>
              <ul className="mt-1 text-gray-700">
                {(l.items || []).map((i, k) => <li key={k}>{i.quantity} × {i.name} <span className="text-gray-400">({rs(i.price * i.quantity)})</span></li>)}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
