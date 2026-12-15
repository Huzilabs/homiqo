import Link from "@/components/admin/AdminLink";
import { AlertTriangle, Banknote, Clock, Megaphone, Package, ShoppingCart, TrendingUp, Truck } from "lucide-react";
import StatusBadge from "@/components/admin/StatusBadge";
import PushToggle from "@/components/admin/PushToggle";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatPrice } from "@/lib/format";
import type { Order, Product } from "@/lib/types";

export default async function AdminDashboard() {
  const supabase = await createClient();
  const pkDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" }); // YYYY-MM-DD in Pakistan time
  // Last 30 Pakistan calendar days (today + 29 before), the same window for orders, profit and ads
  const startDay = pkDay(new Date(Date.now() - 29 * 864e5));
  const since = `${startDay}T00:00:00+05:00`;
  const [{ data: orders }, { data: recent }, { data: products }, { data: ads }, { data: pr }] = await Promise.all([
    supabase.from("orders").select("status,total,created_at").gte("created_at", since),
    supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(8),
    supabase.from("products").select("id,name,stock,is_active").order("stock"),
    // Meta ad spend per day (synced hourly from Ads Manager by public.meta_ads_sync)
    supabase.from("ad_spend_daily").select("day, spend").gte("day", startDay),
    // Real profit: delivered orders only, returns cost their courier fee (supabase/real_profit.sql)
    supabase.rpc("admin_profit", { p_from: since, p_to: new Date(Date.now() + 864e5).toISOString() }),
  ]);
  const spendByDay = new Map(((ads || []) as { day: string; spend: number }[]).map((a) => [a.day, Number(a.spend)]));
  const P = (pr || {}) as Record<string, number>;
  const num = (k: string) => Number(P[k] || 0);
  const rs = (n: number) => formatPrice(Math.round(n));

  const list = (orders || []) as Pick<Order, "status" | "total" | "created_at">[];
  const valid = list.filter((o) => o.status !== "cancelled");
  const revenue = valid.reduce((s, o) => s + Number(o.total), 0);
  const pending = list.filter((o) => o.status === "pending").length;
  const lowStock = ((products || []) as Pick<Product, "id" | "name" | "stock" | "is_active">[]).filter((p) => p.is_active && p.stock <= 5);

  // last 14 days
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (13 - i));
    return d;
  });
  const perDay = days.map((d) => {
    const next = new Date(d);
    next.setDate(d.getDate() + 1);
    const dayOrders = valid.filter((o) => new Date(o.created_at) >= d && new Date(o.created_at) < next);
    return { d, count: dayOrders.length, total: dayOrders.reduce((s, o) => s + Number(o.total), 0), ads: spendByDay.get(pkDay(d)) || 0 };
  });
  const maxDay = Math.max(1, ...perDay.map((p) => Math.max(p.total, p.ads)));
  const gross = num("revenue") - num("product_cost");
  const courier = num("courier_delivered") + num("courier_returned");
  const netProfit = num("profit");

  const stats = [
    { label: "Orders (30 days)", value: valid.length.toString(), icon: ShoppingCart, hint: `${num("delivered_orders")} delivered · ${num("returned_orders")} returned · ${num("open_orders")} on the way` },
    { label: "Sales (30 days)", value: formatPrice(revenue), icon: Banknote, hint: `Delivered (cash in): ${rs(num("revenue"))}` },
    { label: "Gross profit (delivered)", value: rs(gross), icon: Package, hint: `${rs(num("revenue"))} paid by customers − ${rs(num("product_cost"))} product cost` },
    { label: "Ad spend (30 days)", value: rs(num("ads")), icon: Megaphone, hint: valid.length ? `Cost per order: ${rs(num("ads") / valid.length)}` : "Meta ads" },
    { label: "Courier charges (30 days)", value: rs(courier), icon: Truck, hint: `Delivered ${rs(num("courier_delivered"))} · Returned ${rs(num("courier_returned"))}${num("courier_estimated") ? ` (incl. ${rs(num("courier_estimated"))} estimated)` : ""}` },
    { label: "Real profit (30 days)", value: rs(netProfit), icon: TrendingUp, tone: netProfit < 0 ? "text-rose-600" : "text-emerald-700", hint: `Delivered orders − product cost − courier (incl. returns) − ads. ${num("open_orders")} orders (${rs(num("open_value"))}) on the way count once delivered.`, href: "/admin/profit" },
    { label: "Expected profit (incl. confirmed)", value: rs(num("expected_profit")), icon: TrendingUp, tone: num("expected_profit") < 0 ? "text-rose-600" : "text-emerald-700", hint: `Real profit + full profit of ${num("confirmed_orders")} confirmed/packed/shipped orders (${rs(num("confirmed_value"))}). A returned order drops out by itself; its courier fee stays.`, href: "/admin/profit" },
    { label: "Awaiting confirmation", value: pending.toString(), icon: Clock, href: "/admin/orders?status=pending" },
  ];


  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold">Dashboard</h1>
      <PushToggle variant="banner" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, href, hint, tone }: { label: string; value: string; icon: typeof Package; href?: string; hint?: string; tone?: string }) => {
          const body = (
            <>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Icon className="h-5 w-5" /></div>
              <p className="mt-3 text-xs text-gray-500 sm:text-sm">{label}</p>
              <p className={`text-xl font-extrabold sm:text-2xl ${tone || ""}`}>{value}</p>
              {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
            </>
          );
          return href ? (
            <Link key={label} href={href} className="card p-5 hover:shadow-lift">{body}</Link>
          ) : (
            <div key={label} className="card p-5">{body}</div>
          );
        })}
      </div>

      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold">Sales vs ad spend — last 14 days</p>
          <p className="flex items-center gap-4 text-xs text-gray-500">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand-500" /> Sales</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-accent-500" /> Ad spend</span>
          </p>
        </div>
        <div className="mt-5 flex h-40 items-end gap-1.5 sm:gap-2">
          {perDay.map((p) => (
            <div key={p.d.toISOString()} className="group relative flex h-full flex-1 items-end gap-0.5">
              <div
                className="flex-1 rounded-t-md bg-brand-500 transition group-hover:bg-brand-600"
                style={{ height: `${Math.max(2, (p.total / maxDay) * 100)}%`, opacity: p.total ? 1 : 0.25 }}
              />
              <div
                className="w-1/3 rounded-t-sm bg-accent-500"
                style={{ height: `${Math.max(1, (p.ads / maxDay) * 100)}%`, opacity: p.ads ? 0.9 : 0.2 }}
              />
              <span className="pointer-events-none absolute -top-9 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-white group-hover:block">
                {p.count} order{p.count === 1 ? "" : "s"} · {formatPrice(p.total)} · ads {formatPrice(Math.round(p.ads))}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[11px] text-gray-400">
          <span>{days[0].toLocaleDateString("en-PK", { day: "numeric", month: "short", timeZone: "Asia/Karachi" })}</span>
          <span>Today</span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card overflow-hidden lg:col-span-2">
          <div className="flex items-center justify-between border-b p-5">
            <p className="font-bold">Recent orders</p>
            <Link href="/admin/orders" className="text-sm font-semibold text-brand-700 hover:underline">View all</Link>
          </div>
          <ul className="divide-y">
            {((recent || []) as Order[]).map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{o.order_number} <span className="font-normal text-gray-500">· {o.customer_name}</span></p>
                    <p className="text-xs text-gray-500">{formatDate(o.created_at)} · {o.city}</p>
                  </div>
                  <StatusBadge status={o.status} />
                  <p className="w-24 text-right text-sm font-semibold">{formatPrice(o.total)}</p>
                </Link>
              </li>
            ))}
            {!recent?.length && <li className="p-8 text-center text-sm text-gray-500">No orders yet.</li>}
          </ul>
        </div>
        <div className="card h-fit p-5">
          <p className="flex items-center gap-2 font-bold"><AlertTriangle className="h-4 w-4 text-amber-500" /> Low stock</p>
          <ul className="mt-3 space-y-2 text-sm">
            {lowStock.map((p) => (
              <li key={p.id} className="flex justify-between gap-3">
                <Link href={`/admin/products/${p.id}`} className="truncate hover:text-brand-700">{p.name}</Link>
                <span className={`font-semibold ${p.stock === 0 ? "text-rose-600" : "text-amber-600"}`}>{p.stock}</span>
              </li>
            ))}
            {lowStock.length === 0 && <li className="text-gray-500">All products are well stocked.</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
