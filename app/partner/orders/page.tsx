import Link from "@/components/admin/AdminLink";
import RangeFilter from "@/components/admin/RangeFilter";
import StatusBadge from "@/components/admin/StatusBadge";
import { pkBounds, resolveRange } from "@/lib/date-range";
import { STATUS_LABEL } from "@/lib/format";
import { partnerSession } from "@/lib/partner";

export const dynamic = "force-dynamic";
export const metadata = { title: "Orders" };

type Row = {
  order_number: string; created_at: string; status: string; customer_name: string; phone: string; city: string;
  courier: string | null; tracking_number: string | null; items: { name: string; quantity: number; line_total: number }[];
  category_total: number; shipping_fee: number; order_total: number;
};
const rs = (n: number) => "Rs " + Math.round(n || 0).toLocaleString("en-PK");
const when = (iso: string) => new Date(iso).toLocaleString("en-PK", { timeZone: "Asia/Karachi", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const STATUSES = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"];

export default async function PartnerOrders({ searchParams }: { searchParams: Promise<{ range?: string; status?: string }> }) {
  const { range = "30d", status: s } = await searchParams;
  const status = s && STATUSES.includes(s) ? s : null;
  const { since, until } = resolveRange(range);
  const { from, to } = pkBounds(since, until);
  const { supabase } = await partnerSession();
  const { data, error } = await supabase.rpc("partner_orders", { p_from: from, p_to: to, p_status: status });
  const rows = (data || []) as Row[];
  const tab = (key: string | null, label: string) => (
    <Link
      key={label}
      href={`/partner/orders?range=${range}${key ? `&status=${key}` : ""}`}
      className={`whitespace-nowrap border px-3 py-1.5 text-sm font-medium ${status === key ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700"}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">Orders</h1>
        <p className="text-sm text-gray-500">{rows.length} orders. Amounts are for these products plus the delivery fee.</p>
      </div>
      <RangeFilter base="/partner/orders" active={range} extra={status ? `&status=${status}` : ""} />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        {tab(null, "All")}
        {STATUSES.map((k) => tab(k, k === "pending" ? "Pending" : STATUS_LABEL[k]))}
      </div>
      {error && <div className="border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Could not load: {error.message}</div>}
      {rows.length === 0 ? (
        <p className="card p-6 text-sm text-gray-500">No orders in this period.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((o) => (
            <li key={o.order_number} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-bold">{o.order_number} <span className="ml-1 text-xs font-normal text-gray-500">{when(o.created_at)}</span></p>
                  <p className="text-sm text-gray-600">{o.customer_name} · {o.phone} · {o.city}</p>
                </div>
                <StatusBadge status={o.status} />
              </div>
              <ul className="mt-2 text-sm">
                {(o.items || []).map((i, n) => (
                  <li key={n} className="flex justify-between gap-2"><span>{i.quantity} × {i.name}</span><span className="text-gray-600">{rs(i.line_total)}</span></li>
                ))}
                {Number(o.shipping_fee) > 0 && (
                  <li className="flex justify-between gap-2 text-gray-500"><span>Delivery fee</span><span>{rs(o.shipping_fee)}</span></li>
                )}
              </ul>
              <div className="mt-2 flex flex-wrap justify-between gap-2 border-t border-gray-100 pt-2 text-xs text-gray-500">
                <span>{o.courier ? `${o.courier}${o.tracking_number ? ` · ${o.tracking_number}` : ""}` : "Not booked yet"}</span>
                <span className="font-semibold text-gray-800">Total {rs(Number(o.category_total) + Number(o.shipping_fee || 0))}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
