"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, BadgeCheck, Quote, Star, Users } from "lucide-react";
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
  const [all, setAll] = useState(false);
  const shown = all ? reviews : reviews.slice(0, 5);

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

        <div className="-mx-5 mt-9 flex snap-x gap-4 overflow-x-auto px-5 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {shown.map((r) => (
            <figure key={r.id} className="relative flex w-[270px] shrink-0 snap-start flex-col rounded-2xl border border-ink/5 bg-white p-5 shadow-[0_8px_30px_-18px_rgba(14,42,40,.25)] sm:w-auto">
              <span aria-hidden className="absolute -top-3 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-[#E3EDCB] text-[#2F4A23]">
                <Quote className="h-4 w-4 fill-current" />
              </span>
              <Stars rating={r.rating} size="h-[18px] w-[18px]" />
              <blockquote className="mt-3 line-clamp-4 flex-1 text-[15px] leading-relaxed text-ink/85" dir="auto">“{r.comment}”</blockquote>
              <figcaption className="mt-4">
                <span className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1E5B3A] text-[14px] font-bold text-white">
                    {(r.name || "?").trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 leading-tight">
                    <span className="flex items-center gap-1 text-[14px] font-semibold text-ink">
                      <span className="truncate">{r.name}</span>
                      {r.verified && <BadgeCheck className="h-4 w-4 shrink-0 fill-[#1E8A4C] text-white" aria-label="Verified buyer" />}
                    </span>
                    {r.city && <span className="text-[12px] text-ink/50">{r.city}</span>}
                  </span>
                </span>
                {r.product && (
                  <Link href={`/product/${r.product.slug}`} className="mt-3 flex items-center gap-2.5 rounded-xl bg-[#F4F7EC] p-1.5 pr-3 transition hover:bg-[#EAF0DC]">
                    {r.product.image && (
                      <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-white">
                        <ProductImage src={r.product.image} alt={r.product.name} sizes="40px" />
                      </span>
                    )}
                    <span className="line-clamp-2 text-[12px] font-medium leading-snug text-ink/70">{r.product.name}</span>
                  </Link>
                )}
              </figcaption>
            </figure>
          ))}
        </div>

        {reviews.length > 5 && (
          <div className="mt-9 flex items-center justify-center gap-5">
            <span aria-hidden className="hidden h-px w-32 bg-[#B9D48A] sm:block" />
            <button
              type="button"
              onClick={() => setAll((v) => !v)}
              className="inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-[#1E7A45] to-[#155C34] px-8 text-[15px] font-semibold text-white shadow-md transition hover:brightness-110"
            >
              {all ? "Show fewer reviews" : "View more reviews"} <ArrowRight className={`h-4 w-4 transition ${all ? "-rotate-90" : ""}`} />
            </button>
            <span aria-hidden className="hidden h-px w-32 bg-[#B9D48A] sm:block" />
          </div>
        )}
      </div>
    </section>
  );
}
