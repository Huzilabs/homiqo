"use client";
import { freeDelivery, orderable } from "@/lib/config";
import Link from "next/link";
import { useRef, useState } from "react";
import { Play, Star } from "lucide-react";
import HoverVideo from "./HoverVideo";
import ProductImage from "./ProductImage";
import { discountPercent, formatPrice, previewVideo } from "@/lib/format";
import { useCart } from "@/lib/cart";
import type { Product } from "@/lib/types";

/**
 * The one product card used everywhere (home, shop, categories, "also bought"):
 * boxed card, photo (hover plays the video), centred name, stars, price, tags,
 * orange "Buy now" (same as the product page) and an "add to cart" link.
 */
export default function ProductCard({
  product,
  priority,
  sold,
  rating,
}: {
  product: Product;
  priority?: boolean;
  sold?: number;
  rating?: { average: number; count: number };
}) {
  const { add } = useCart();
  const [playing, setPlaying] = useState(false);
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const off = discountPercent(product.price, product.compare_at_price);
  const soldOut = !orderable(product);
  const combo = (product.components || []).length > 0;
  const video = previewVideo(product.videos);
  const href = `/product/${product.slug}`;

  const start = () => {
    // Phones fire "mouseenter" on touch/scroll — only auto-preview on real hover devices (mouse)
    if (!video || typeof window === "undefined" || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPlaying(true), 200);
  };
  const stop = () => {
    clearTimeout(timer.current);
    setPlaying(false);
  };

  return (
    <div
      className="group flex h-full flex-col rounded-xl border border-ink/10 bg-white p-2 transition hover:border-brand-200 hover:shadow-card sm:p-2.5"
      onMouseEnter={start}
      onMouseLeave={stop}
    >
      <div className="relative aspect-square overflow-hidden rounded-lg bg-white">
        <Link href={href} className="absolute inset-0" aria-label={product.name}>
          <ProductImage src={product.images[0]} alt={product.name} priority={priority} sizes="(max-width: 768px) 50vw, 25vw" />
          <HoverVideo url={video} active={playing} />
        </Link>

        <div data-nosnippet className="pointer-events-none absolute left-1.5 top-1.5 flex flex-col items-start gap-1">
          {soldOut ? (
            <span className="rounded bg-ink/80 px-2 py-0.5 text-[11px] font-semibold text-white">Sold out</span>
          ) : off > 0 ? (
            <span className="rounded bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white sm:text-[12px]">-{off}%</span>
          ) : null}
        </div>

        {video && (
          <button
            type="button"
            onClick={() => setPlaying((v) => !v)}
            aria-label={playing ? "Stop preview" : "Play preview"}
            className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-ink shadow-sm transition hover:bg-white sm:h-8 sm:w-8"
          >
            <Play className={`h-3.5 w-3.5 fill-current ${playing ? "opacity-40" : ""}`} />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col items-center px-1 pt-3 text-center">
        <Link href={href} className="line-clamp-2 min-h-[2.6em] text-[13.5px] font-semibold leading-snug text-ink transition hover:text-brand-600 sm:text-[15px]">
          {product.name}
        </Link>

        {rating && rating.count > 0 && (
          <p className="mt-1 flex items-center gap-1 text-[11.5px] text-ink/55" aria-label={`Rated ${rating.average} out of 5`}>
            <span className="flex">
              {[1, 2, 3, 4, 5].map((i) => (
                <Star key={i} className={`h-3.5 w-3.5 ${i <= Math.round(rating.average) ? "fill-accent-500 text-accent-500" : "fill-ink/10 text-ink/10"}`} />
              ))}
            </span>
            ({rating.count})
          </p>
        )}

        <p className="mt-1.5 flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5">
          <span className={`text-[17px] font-bold sm:text-[18px] ${off > 0 ? "text-accent-600" : "text-ink"}`}>{formatPrice(product.price)}</span>
          {off > 0 && <span data-nosnippet className="text-xs text-ink/40 line-through">{formatPrice(product.compare_at_price!)}</span>}
        </p>
        {sold != null && sold >= 3 && <p data-nosnippet className="mt-0.5 text-[11.5px] font-medium text-accent-700">🔥 {sold} sold this week</p>}

        <p data-nosnippet className="mt-1.5 flex flex-wrap justify-center gap-1 text-[10.5px] font-semibold">
          <span className="rounded-sm bg-leaf-100 px-1.5 py-0.5 text-leaf-600">{freeDelivery(product.category) ? "Free delivery · COD" : "Cash on delivery"}</span>
          {Number(product.bundle_save) > 0 && !soldOut && !combo && (
            <span className="rounded-sm bg-accent-50 px-1.5 py-0.5 text-accent-700">Buy 2, save {formatPrice(Number(product.bundle_save))}</span>
          )}
        </p>

        <div className="mt-auto w-full pt-3">
          {soldOut ? (
            <span className="flex h-10 w-full items-center justify-center rounded border border-ink/15 text-[13px] font-semibold text-ink/45">Sold out</span>
          ) : (
            <>
              <Link
                href={href}
                data-nosnippet
                className="flex h-10 w-full items-center justify-center rounded bg-accent-600 text-[13.5px] font-semibold text-white transition hover:bg-accent-700"
              >
                Buy now
              </Link>
              <button
                type="button"
                data-nosnippet
                onClick={() => { add(product, 1); setAdded(true); setTimeout(() => setAdded(false), 1800); }}
                className="mt-1 w-full py-1 text-[12px] font-medium text-ink/55 underline-offset-2 transition hover:text-brand-600 hover:underline"
              >
                {added ? "✓ Added to cart" : "or add to cart"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
