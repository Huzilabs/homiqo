"use client";
import Link from "next/link";
import { Star } from "lucide-react";
import ProductImage from "./ProductImage";
import { discountPercent, formatPrice } from "@/lib/format";
import { useCart } from "@/lib/cart";
import type { Product } from "@/lib/types";

/** Boxed product card for collection pages: image, centred name, stars, price, Buy now + add to cart. */
export default function BoxProductCard({
  product,
  priority,
  rating,
  sold,
}: {
  product: Product;
  priority?: boolean;
  rating?: { average: number; count: number };
  sold?: number;
}) {
  const { add } = useCart();
  const off = discountPercent(product.price, product.compare_at_price);
  const soldOut = product.stock <= 0;
  const combo = (product.components || []).length > 0;
  const href = `/product/${product.slug}`;

  return (
    <div className="group flex h-full flex-col rounded-xl border border-brand-100 bg-white p-2.5 transition hover:border-brand-300 hover:shadow-card sm:p-3">
      <Link href={href} className="relative block aspect-square overflow-hidden rounded-lg bg-white" aria-label={product.name}>
        <ProductImage src={product.images[0]} alt={product.name} priority={priority} sizes="(max-width: 768px) 50vw, 25vw" />
        <span data-nosnippet className="pointer-events-none absolute left-1.5 top-1.5 flex flex-col items-start gap-1">
          {soldOut ? (
            <span className="rounded bg-ink/80 px-2 py-0.5 text-[11px] font-semibold text-white">Sold out</span>
          ) : off > 0 ? (
            <span className="rounded bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">-{off}%</span>
          ) : null}
          {combo && !soldOut && <span className="rounded bg-accent-500 px-2 py-0.5 text-[11px] font-bold text-white">Combo</span>}
          {!combo && sold != null && sold >= 3 && !soldOut && (
            <span className="rounded bg-leaf-100 px-2 py-0.5 text-[11px] font-semibold text-leaf-600">Best seller</span>
          )}
        </span>
      </Link>

      <div className="flex flex-1 flex-col items-center px-1 pt-3 text-center">
        <Link href={href} className="line-clamp-2 min-h-[2.6em] text-[13.5px] font-semibold leading-snug text-ink transition hover:text-brand-600 sm:text-[15px]">
          {product.name}
        </Link>
        {rating && rating.count > 0 ? (
          <p className="mt-1.5 flex items-center gap-1 text-[12px] text-ink/55" aria-label={`Rated ${rating.average} out of 5`}>
            <span className="flex">
              {[1, 2, 3, 4, 5].map((i) => (
                <Star key={i} className={`h-3.5 w-3.5 ${i <= Math.round(rating.average) ? "fill-accent-500 text-accent-500" : "fill-ink/10 text-ink/10"}`} />
              ))}
            </span>
            {rating.count} {rating.count === 1 ? "review" : "reviews"}
          </p>
        ) : (
          <p data-nosnippet className="mt-1.5 text-[12px] font-medium text-leaf-600">Free delivery · COD</p>
        )}
        <p className="mt-1.5 flex flex-wrap items-baseline justify-center gap-x-2">
          <span className={`text-[17px] font-bold sm:text-[18px] ${off > 0 ? "text-accent-600" : "text-ink"}`}>{formatPrice(product.price)}</span>
          {off > 0 && <span data-nosnippet className="text-[12px] text-ink/40 line-through">{formatPrice(product.compare_at_price!)}</span>}
        </p>
        {Number(product.bundle_save) > 0 && !combo && !soldOut && (
          <p data-nosnippet className="mt-0.5 text-[11.5px] font-semibold text-accent-700">Buy 2, save {formatPrice(Number(product.bundle_save))}</p>
        )}

        <div className="mt-auto w-full pt-3">
          {soldOut ? (
            <span className="flex h-10 w-full items-center justify-center rounded-md border border-ink/20 text-[12.5px] font-semibold uppercase tracking-wider text-ink/50">Sold out</span>
          ) : (
            <Link href={href} data-nosnippet className="flex h-10 w-full items-center justify-center rounded-md bg-brand-600 text-[12.5px] font-semibold uppercase tracking-wider text-white transition hover:bg-brand-700">
              Buy now
            </Link>
          )}
          {!soldOut && (
            <button type="button" data-nosnippet onClick={() => add(product, 1)} className="mt-1.5 w-full py-1 text-[11px] font-semibold uppercase tracking-[.14em] text-ink/55 transition hover:text-brand-600">
              Add to cart
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
