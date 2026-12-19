import RangeFilter from "@/components/admin/RangeFilter";
import TrendChart from "@/components/admin/TrendChart";
import { CHART_COLORS } from "@/lib/chart-colors";
import { eachDay, pkBounds, resolveRange } from "@/lib/date-range";
import { partnerSession } from "@/lib/partner";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overview" };

type Summary = {
  category: string;
  by_status: Record<string, number>;
  products: { name: string; slug: string; stock: number; orders: number; units: number; sales: number; delivered_units: number; views: number; visitors: number }[];
  funnel: { visitors: number; view_item: number; add_to_cart: number; begin_checkout: number; purchase: number };
  daily: { date: string; orders: number; units: number }[];
  abandoned_open: number;
  delivery: number;
  ads: number; // Meta spend of this category's campaigns, before tax
  ads_tax_rate: number;
};

const num = (n: number) => Math.round(n || 0).toLocaleString("en-PK");
const rs = (n: number) => "Rs " + num(n);
const pct = (a: number, b: number) => (b > 0 ? `${((a / b) * 100).toFixed(1)}%` : "—");

export default async function PartnerOverview({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { range = "7d" } = await searchParams;
  const { since, until } = resolveRange(range);
  const { from, to } = pkBounds(since, until);
  const { supabase } = await partnerSession();
  const { data, error } = await supabase.rpc("partner_summary", { p_from: from, p_to: to });
  const s = data as Summary | null;
  const st = s?.by_status || {};
  const total = Object.values(st).reduce((a, b) => a + b, 0);
  const live = total - (st.cancelled || 0);
  const units = (s?.products || []).reduce((a, p) => a + Number(p.units), 0);
  const sales = (s?.products || []).reduce((a, p) => a + Number(p.sales), 0);
  const delivery = Number(s?.delivery || 0);
  const ads = Number(s?.ads || 0);
  const taxRate = Number(s?.ads_tax_rate || 0);
  const adTax = ads * taxRate;
  const byDay = new Map((s?.daily || []).map((d) => [d.date, d]));
  const trend = eachDay(since, until).map((date) => ({ date, orders: Number(byDay.get(date)?.orders || 0), units: Number(byDay.get(date)?.units || 0) }));
  const f = s?.funnel || { visitors: 0, view_item: 0, add_to_cart: 0, begin_checkout: 0, purchase: 0 };

  const tiles = [
    { label: "Orders", value: num(live), hint: `${num(st.cancelled || 0)} cancelled` },
    { label: "Units sold", value: num(units) },
    { label: "Sales (with delivery)", value: rs(sales + delivery), hint: `${rs(sales)} products + ${rs(delivery)} delivery` },
    { label: "Delivered", value: num(st.delivered || 0), hint: `${num(st.shipped || 0)} on the way` },
    { label: "Product visitors", value: num(f.visitors) },
    { label: "Abandoned checkouts", value: num(s?.abandoned_open || 0) },
  ];
  const steps = [
    { label: "Viewed a product", n: f.view_item },
    { label: "Added to cart", n: f.add_to_cart },
    { label: "Started checkout", n: f.begin_checkout },
    { label: "Ordered on website", n: f.purchase },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold">{s?.category || "Skincare"} overview</h1>
        <p className="text-sm text-gray-500">Only {s?.category || "Skincare"} products are counted on these pages. Orders with other products show only the {s?.category || "Skincare"} items.</p>
      </div>
      <RangeFilter base="/partner" active={range} />
      {error && <div className="border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Could not load: {error.message}</div>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {tiles.map((t) => (
          <div key={t.label} className="card p-4">
            <p className="text-xs font-medium text-gray-500">{t.label}</p>
            <p className="mt-1 text-xl font-extrabold">{t.value}</p>
            {t.hint && <p className="text-xs text-gray-400">{t.hint}</p>}
          </div>
        ))}
      </div>

      <div className="card p-4">
        <h2 className="font-bold">Ad cost</h2>
        <p className="text-xs text-gray-500">Facebook and Instagram ads for {s?.category || "Skincare"} products only. Updated every hour.</p>
        <dl className="mt-3 max-w-md space-y-2 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-gray-600">Ads</dt><dd className="font-semibold">{rs(ads)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-gray-600">Tax ({num(taxRate * 100)}%)</dt><dd className="font-semibold">{rs(adTax)}</dd></div>
          <div className="flex justify-between gap-4 border-t border-gray-200 pt-2 text-base"><dt className="font-bold">Total ad cost</dt><dd className="font-extrabold">{rs(ads + adTax)}</dd></div>
        </dl>
      </div>

      <div className="card p-4">
        <h2 className="mb-3 font-bold">Orders per day</h2>
        <TrendChart
          data={trend}
          format="number"
          series={[{ key: "orders", label: "Orders", color: CHART_COLORS[0] }, { key: "units", label: "Units", color: CHART_COLORS[1] }]}
          extra={[]}
          label="Orders and units per day"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card overflow-x-auto p-4 lg:col-span-2">
          <h2 className="mb-3 font-bold">Products</h2>
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs text-gray-500">
              <tr><th className="py-2">Product</th><th className="text-right">Visitors</th><th className="text-right">Orders</th><th className="text-right">Units</th><th className="text-right">Delivered</th><th className="text-right">Sales</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(s?.products || []).map((p) => (
                <tr key={p.slug}>
                  <td className="py-2 pr-2">{p.name}</td>
                  <td className="text-right">{num(p.visitors)}</td>
                  <td className="text-right">{num(p.orders)}</td>
                  <td className="text-right">{num(p.units)}</td>
                  <td className="text-right">{num(p.delivered_units)}</td>
                  <td className="text-right">{rs(p.sales)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card p-4">
          <h2 className="mb-3 font-bold">Website funnel</h2>
          <ul className="space-y-3 text-sm">
            {steps.map((x, i) => (
              <li key={x.label}>
                <div className="flex justify-between"><span>{x.label}</span><span className="font-semibold">{num(x.n)}</span></div>
                <div className="mt-1 h-2 rounded bg-gray-100"><div className="h-2 rounded bg-brand-600" style={{ width: `${steps[0].n ? Math.max(2, (x.n / steps[0].n) * 100) : 0}%` }} /></div>
                {i > 0 && <p className="text-xs text-gray-400">{pct(x.n, steps[i - 1].n)} of previous step</p>}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-gray-400">Orders taken on WhatsApp are in the order counts but not in this website funnel.</p>
        </div>
      </div>
    </div>
  );
}
