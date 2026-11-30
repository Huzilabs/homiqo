"use client";
import Link from "next/link";
import { BadgeCheck, Quote, Star, Users } from "lucide-react";
import ProductImage from "./ProductImage";
import Stars from "./Stars";

export type ShowcaseReview = {
  id: string;
  name: string;
  city: string | null;
  rating: number;
  comment: string;
  verified: boolean;
  product?: { name: string; slug: string; image?: string };
};

/** Home page "What customers say": header with real stats, review cards, "View more reviews". */
export default function ReviewsShowcase({ reviews, stats }: { reviews: ShowcaseReview[]; stats: { count: number; average: number } }) {
  const Card = ({ r }: { r: ShowcaseReview }) => (
    <figure className="relative flex w-[290px] shrink-0 flex-col rounded-2xl border border-ink/5 bg-white p-6 shadow-[0_10px_34px_-20px_rgba(14,42,40,.3)] sm:w-[380px]">
      <span aria-hidden className="absolute -top-3 right-5 flex h-11 w-11 items-center justify-center rounded-full bg-[#E3EDCB] text-[#2F4A23]">
        <Quote className="h-[18px] w-[18px] fill-current" />
      </span>
      <Stars rating={r.rating} size="h-5 w-5" />
      <blockquote className="mt-3 line-clamp-3 min-h-[4.9em] flex-1 text-[16px] leading-relaxed text-ink/85 sm:text-[17px]" dir="auto">“{r.comment}”</blockquote>
      <figcaption className="mt-4 flex items-center gap-3 border-t border-ink/5 pt-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1E5B3A] text-[15px] font-bold text-white">
          {(r.name || "?").trim().charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="flex items-center gap-1 text-[15px] font-semibold text-ink">
            <span className="truncate">{r.name}</span>
            {r.verified && <BadgeCheck className="h-4 w-4 shrink-0 fill-[#1E8A4C] text-white" aria-label="Verified buyer" />}
          </span>
          {r.product ? (
            <Link href={`/product/${r.product.slug}`} className="mt-0.5 block truncate text-[12.5px] text-ink/55 hover:text-brand-600">{r.product.name}</Link>
          ) : r.city ? (
            <span className="text-[12.5px] text-ink/55">{r.city}</span>
          ) : null}
        </span>
        {r.product?.image && (
          <Link href={`/product/${r.product.slug}`} className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#F1F4E6]" aria-label={r.product.name}>
            <ProductImage src={r.product.image} alt={r.product.name} sizes="56px" />
          </Link>
        )}
      </figcaption>
    </figure>
  );

  return (
    <section className="relative overflow-hidden bg-[#FBF5EC] py-14 sm:py-20">
      <div className="container-x">
        <div className="grid items-end gap-6 lg:grid-cols-[1fr_auto_1fr]">
          <div className="hidden lg:block" />
          <div className="text-center">
            <p className="flex items-center justify-center gap-4 text-[12px] font-bold uppercase tracking-[.26em] text-accent-600">
              <span aria-hidden className="h-px w-14 bg-accent-500/60" /> What customers say <span aria-hidden className="h-px w-14 bg-accent-500/60" />
            </p>
            <h2 className="mt-3 font-serif text-[2rem] font-semibold leading-tight text-[#123A2C] sm:text-[2.8rem]">
              Real Reviews from Our{" "}
              <span className="relative inline-block">
                <svg aria-hidden viewBox="0 0 200 20" preserveAspectRatio="none" className="absolute -bottom-1 left-0 h-[0.3em] w-full text-[#B9D48A]/80">
                  <path d="M2 12 C 50 5, 120 6, 198 9 L 197 16 C 130 13, 60 15, 3 18 Z" fill="currentColor" />
                </svg>
                <span className="relative">Customers</span>
              </span>
            </h2>
            <p className="mt-3 text-[15px] text-ink/60 sm:text-[16px]">Verified buyers from across Pakistan, in their own words.</p>
          </div>
          {stats.count > 0 && (
            <div className="flex justify-center lg:justify-end">
              <div className="inline-flex items-center gap-5 rounded-full bg-[#E9F0DA] px-6 py-3">
                <span className="flex items-center gap-2.5">
                  <Users className="h-7 w-7 text-[#1E5B3A]" strokeWidth={1.5} />
                  <span className="leading-tight">
                    <b className="block text-[18px] text-ink">{stats.count}</b>
                    <span className="text-[11.5px] text-ink/65">Reviews</span>
                  </span>
                </span>
                <span aria-hidden className="h-9 w-px bg-ink/15" />
                <span className="flex items-center gap-2.5">
                  <Star className="h-7 w-7 text-[#1E5B3A]" strokeWidth={1.5} />
                  <span className="leading-tight">
                    <b className="block text-[18px] text-ink">{stats.average.toFixed(1)}/5</b>
                    <span className="whitespace-nowrap text-[11.5px] text-ink/65">Average rating</span>
                  </span>
                </span>
              </div>
            </div>
          )}
        </div>

      </div>

      {/* auto-scrolling strip, moving left → right; pauses on hover / touch; respects "reduce motion" */}
      <div className="group relative mt-10 overflow-hidden py-4 [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
        <div
          className="flex w-max animate-marquee gap-6 pr-6 group-hover:[animation-play-state:paused] motion-reduce:animate-none"
          style={{ animationDuration: `${Math.max(30, reviews.length * 7)}s`, animationDirection: "reverse" }}
        >
          {[...reviews, ...reviews].map((r, i) => (
            <div key={`${r.id}-${i}`} aria-hidden={i >= reviews.length || undefined}>
              <Card r={r} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
