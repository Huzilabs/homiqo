"use client";
import Link from "@/components/admin/AdminLink";
import { useState } from "react";

export interface PeriodRow {
  period: string;
  visitors: number;
  sessions: number;
  pageviews: number;
  product_views: number;
  checkouts: number;
  purchases: number;
  orders: number;
  revenue: number;
  ad_spend: number;
}

export type CompareUnit = "day" | "week" | "month";

const UNITS: { key: CompareUnit; label: string }[] = [
  { key: "day", label: "Days" },
  { key: "week", label: "Weeks" },
  { key: "month", label: "Months" },
];

const num = (n: number) => Math.round(n).toLocaleString("en-PK");
const rs = (n: number) => "Rs " + Math.round(n).toLocaleString("en-PK");
const pctv = (n: number) => `${n.toFixed(1)}%`;

/** Each metric: how to read it from a row, how to show it, and whether lower is better (costs). */
const METRICS: { key: string; label: string; get: (r: PeriodRow) => number | null; fmt: (n: number) => string; lowerBetter?: boolean; table?: boolean }[] = [
  { key: "visitors", label: "Visitors", get: (r) => r.visitors, fmt: num, table: true },
  { key: "product_views", label: "Viewed a product", get: (r) => r.product_views, fmt: num },
  { key: "checkouts", label: "Opened order form", get: (r) => r.checkouts, fmt: num, table: true },
  { key: "orders", label: "Orders", get: (r) => r.orders, fmt: num, table: true },
  { key: "revenue", label: "Revenue", get: (r) => r.revenue, fmt: rs, table: true },
  { key: "conv", label: "Conversion rate", get: (r) => (r.visitors ? (r.orders / r.visitors) * 100 : null), fmt: pctv, table: true },
  { key: "form", label: "Form → order", get: (r) => (r.checkouts ? (r.purchases / r.checkouts) * 100 : null), fmt: pctv },
  { key: "aov", label: "Average order", get: (r) => (r.orders ? r.revenue / r.orders : null), fmt: rs },
  { key: "ad_spend", label: "Ad spend", get: (r) => r.ad_spend, fmt: rs, lowerBetter: true, table: true },
  { key: "cpo", label: "Ad cost per order", get: (r) => (r.orders && r.ad_spend ? r.ad_spend / r.orders : null), fmt: rs, lowerBetter: true, table: true },
];

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function label(p: string, unit: CompareUnit, i: number) {
  const d = new Date(p + "T00:00:00Z");
  const dm = (x: Date) => `${x.getUTCDate()} ${MON[x.getUTCMonth()]}`;
  if (unit === "month") return `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}${i === 0 ? " (so far)" : ""}`;
  if (unit === "week") {
    const end = new Date(d.getTime() + 6 * 864e5);
    return `${dm(d)} – ${dm(end)}${i === 0 ? " (so far)" : ""}`;
  }
  return `${i === 0 ? "Today" : i === 1 ? "Yesterday" : DOW[d.getUTCDay()]} · ${dm(d)}${i === 0 ? " (so far)" : ""}`;
}

function Change({ a, b, lowerBetter }: { a: number | null; b: number | null; lowerBetter?: boolean }) {
  if (a == null || b == null) return <span className="text-gray-300">—</span>;
  if (b === 0) return a === 0 ? <span className="text-gray-400">0%</span> : <span className="text-gray-400">new</span>;
  const ch = ((a - b) / b) * 100;
  if (Math.abs(ch) < 0.5) return <span className="text-gray-400">same</span>;
  const good = lowerBetter ? ch < 0 : ch > 0;
  return (
    <span className={`font-semibold ${good ? "text-emerald-600" : "text-rose-600"}`}>
      {ch > 0 ? "▲" : "▼"} {Math.abs(ch) >= 999 ? ">999" : Math.abs(ch).toFixed(0)}%
    </span>
  );
}

export default function PeriodCompare({ rows, unit, range }: { rows: PeriodRow[]; unit: CompareUnit; range: string }) {
  const [a, setA] = useState(0);
  const [b, setB] = useState(rows.length > 1 ? 1 : 0);
  const A = rows[a];
  const B = rows[b];
  const sel = "w-full border border-gray-300 bg-white px-2 py-1.5 text-sm font-medium outline-none focus:border-gray-900";

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b p-5">
        <div>
          <p className="font-bold">Compare periods</p>
          <p className="text-xs text-gray-500">Pick any two {unit === "day" ? "days" : unit === "week" ? "weeks (Mon–Sun)" : "months"} to put side by side. Pakistan time.</p>
        </div>
        <div className="flex border border-gray-200">
          {UNITS.map((u) => (
            <Link
              key={u.key}
              href={`/admin/analytics?range=${range}&cmp=${u.key}`}
              scroll={false}
              className={`px-3.5 py-1.5 text-sm font-medium ${unit === u.key ? "bg-gray-900 text-white" : "bg-white text-gray-700 hover:bg-gray-50"}`}
            >
              {u.label}
            </Link>
          ))}
        </div>
      </div>

      {A && B ? (
        <div className="p-5">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:max-w-xl">
            <select value={a} onChange={(e) => setA(Number(e.target.value))} className={sel} aria-label="First period">
              {rows.map((r, i) => <option key={r.period} value={i}>{label(r.period, unit, i)}</option>)}
            </select>
            <span className="text-xs font-semibold uppercase text-gray-400">vs</span>
            <select value={b} onChange={(e) => setB(Number(e.target.value))} className={sel} aria-label="Second period">
              {rows.map((r, i) => <option key={r.period} value={i}>{label(r.period, unit, i)}</option>)}
            </select>
          </div>
          {a === 0 && <p className="mt-2 text-xs text-amber-700">The current {unit} isn’t over yet, so its numbers will keep growing.</p>}

          <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden border border-gray-200 bg-gray-200 sm:grid-cols-3 lg:grid-cols-5">
            {METRICS.map((m) => {
              const va = m.get(A);
              const vb = m.get(B);
              return (
                <div key={m.key} className="bg-white p-4">
                  <p className="text-[11px] font-medium uppercase tracking-[.12em] text-gray-500">{m.label}</p>
                  <p className="mt-1.5 text-xl font-bold text-gray-900">{va == null ? "—" : m.fmt(va)}</p>
                  <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-xs text-gray-500">
                    <span>vs {vb == null ? "—" : m.fmt(vb)}</span>
                    <Change a={va} b={vb} lowerBetter={m.lowerBetter} />
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="p-5 text-sm text-gray-500">No data yet.</p>
      )}

      <div className="overflow-x-auto border-t">
        <table className="w-full min-w-[720px] whitespace-nowrap text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-4 py-3">{unit === "day" ? "Day" : unit === "week" ? "Week" : "Month"}</th>
              {METRICS.filter((m) => m.table).map((m) => <th key={m.key} className="px-4 py-3 text-right">{m.label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r, i) => {
              const prev = rows[i + 1];
              const picked = i === a || i === b;
              return (
                <tr key={r.period} className={picked ? "bg-amber-50/60" : "hover:bg-gray-50"}>
                  <td className="px-4 py-2.5 font-medium">{label(r.period, unit, i)}</td>
                  {METRICS.filter((m) => m.table).map((m) => {
                    const v = m.get(r);
                    return (
                      <td key={m.key} className="px-4 py-2.5 text-right">
                        {v == null ? "—" : m.fmt(v)}
                        {prev && <span className="ml-1.5 text-[11px]"><Change a={v} b={m.get(prev)} lowerBetter={m.lowerBetter} /></span>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="px-4 py-3 text-xs text-gray-500">Small arrows compare each row with the one below it (the period before).</p>
      </div>
    </div>
  );
}
