"use client";
import { useMemo, useState } from "react";
import BoxProductCard from "./BoxProductCard";
import type { Product } from "@/lib/types";

const SORTS = [
  { v: "best", l: "Best selling" },
  { v: "price-asc", l: "Price: low to high" },
  { v: "price-desc", l: "Price: high to low" },
  { v: "newest", l: "Newest" },
] as const;

/** "Showing N products · Sort by" bar + boxed product grid (sorting happens in the browser, the page stays cached). */
export default function CollectionGrid({
  products,
  sold = {},
  ratings = {},
  initialSort = "best",
}: {
  products: Product[];
  sold?: Record<string, number>;
  ratings?: Record<string, { average: number; count: number }>;
  initialSort?: string;
}) {
  const [sort, setSort] = useState(SORTS.some((s) => s.v === initialSort) ? initialSort : "best");
  const list = useMemo(() => {
    const l = [...products];
    if (sort === "price-asc") l.sort((a, b) => a.price - b.price);
    else if (sort === "price-desc") l.sort((a, b) => b.price - a.price);
    else if (sort === "newest") l.sort((a, b) => b.created_at.localeCompare(a.created_at));
    else l.sort((a, b) => (sold[b.id] || 0) - (sold[a.id] || 0)); // stable: keeps the shop order for ties
    return l;
  }, [products, sort, sold]);

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13.5px] text-ink/60">
          Showing <b className="text-ink">{list.length}</b> {list.length === 1 ? "product" : "products"}
        </p>
        <label className="flex items-center gap-2.5 text-[12px] font-semibold uppercase tracking-[.12em] text-ink/70">
          Sort by
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="h-10 rounded-md border border-ink/20 bg-white px-3 pr-8 text-[13px] font-semibold normal-case tracking-normal text-ink outline-none focus:border-brand-600"
          >
            {SORTS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {list.map((p, i) => <BoxProductCard key={p.id} product={p} priority={i < 4} sold={sold[p.id]} rating={ratings[p.id]} />)}
      </div>
    </>
  );
}
