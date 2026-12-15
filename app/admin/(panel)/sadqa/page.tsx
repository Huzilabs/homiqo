import { createClient } from "@/lib/supabase/server";
import { formatPrice } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sadqa" };

const SADQA_RATE = 0.04; // 4% of real profit

type Month = {
  month: string; profit: number; revenue: number; product_cost: number; courier_delivered: number; courier_returned: number; ads: number;
  delivered_orders: number; returned_orders: number; open_orders: number; open_value: number;
};

const rs = (n: number) => formatPrice(Math.round(n));
const monthName = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-PK", { month: "long", year: "numeric", timeZone: "UTC" });

export default async function SadqaPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_profit_monthly");
  const months = ((data || []) as Month[]).map((m) => ({ ...m, profit: Number(m.profit) })).reverse();
  const total = months.reduce((s, m) => s + m.profit, 0);
  const sadqa = Math.max(0, total) * SADQA_RATE;
  const open = months.reduce((s, m) => s + Number(m.open_orders), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold">Sadqa</h1>
        <p className="text-sm text-gray-500">4% of real profit (delivered orders − product cost − courier incl. returns − Meta ads), the same profit as on the dashboard.</p>
      </div>
      {error && <div className="border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Could not load: {error.message}</div>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="card p-5">
          <p className="text-sm text-gray-500">Total real profit (all time)</p>
          <p className={`text-2xl font-extrabold ${total < 0 ? "text-rose-600" : "text-emerald-700"}`}>{rs(total)}</p>
          {open > 0 && <p className="mt-1 text-xs text-gray-500">{open} orders still on the way are added once delivered or returned.</p>}
        </div>
        <div className="card p-5">
          <p className="text-sm text-gray-500">Sadqa (4% of total profit)</p>
          <p className="text-2xl font-extrabold text-brand-700">{rs(sadqa)}</p>
          <p className="mt-1 text-xs text-gray-500">{total > 0 ? `4% × ${rs(total)}` : "No sadqa while the total profit is below zero."}</p>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs text-gray-500">
            <tr>
              <th className="px-4 py-2.5">Month</th>
              <th className="px-3 py-2.5 text-right">Delivered</th>
              <th className="px-3 py-2.5 text-right">Returned</th>
              <th className="px-3 py-2.5 text-right">On the way</th>
              <th className="px-3 py-2.5 text-right">Cash in</th>
              <th className="px-3 py-2.5 text-right">Product cost</th>
              <th className="px-3 py-2.5 text-right">Courier</th>
              <th className="px-3 py-2.5 text-right">Ads</th>
              <th className="px-3 py-2.5 text-right">Real profit</th>
              <th className="px-4 py-2.5 text-right">Sadqa 4%</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {months.map((m) => (
              <tr key={m.month}>
                <td className="px-4 py-2.5 font-medium">{monthName(m.month)}</td>
                <td className="px-3 py-2.5 text-right">{m.delivered_orders}</td>
                <td className="px-3 py-2.5 text-right">{m.returned_orders}</td>
                <td className="px-3 py-2.5 text-right">{m.open_orders}</td>
                <td className="px-3 py-2.5 text-right">{rs(Number(m.revenue))}</td>
                <td className="px-3 py-2.5 text-right text-gray-600">{rs(Number(m.product_cost))}</td>
                <td className="px-3 py-2.5 text-right text-gray-600">{rs(Number(m.courier_delivered) + Number(m.courier_returned))}</td>
                <td className="px-3 py-2.5 text-right text-gray-600">{rs(Number(m.ads))}</td>
                <td className={`px-3 py-2.5 text-right font-semibold ${m.profit < 0 ? "text-rose-600" : "text-emerald-700"}`}>{rs(m.profit)}</td>
                <td className="px-4 py-2.5 text-right">{m.profit > 0 ? rs(m.profit * SADQA_RATE) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500">Each month counts the orders placed in that month and the Meta ads spent in it. A month changes until all its orders are delivered or returned.</p>
    </div>
  );
}
