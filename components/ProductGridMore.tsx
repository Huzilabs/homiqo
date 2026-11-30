"use client";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import ProductCard from "./ProductCard";
import type { Product } from "@/lib/types";

/** Product grid that shows the first few, with a "See more" button for the rest. */
export default function ProductGridMore({ products, initial = 8 }: { products: Product[]; initial?: number }) {
  const [open, setOpen] = useState(false);
  const list = open ? products : products.slice(0, initial);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {list.map((p) => <ProductCard key={p.id} product={p} />)}
      </div>
      {!open && products.length > initial && (
        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex h-12 items-center gap-2 rounded-full border border-ink/20 bg-white px-8 text-[14px] font-semibold text-ink shadow-sm transition hover:border-ink hover:bg-ink hover:text-white"
          >
            See more products ({products.length - initial}) <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
}
