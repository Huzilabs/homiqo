import Link from "next/link";
import { Banknote, Home, PackageOpen, RefreshCw, Tags, Truck } from "lucide-react";
import ProductImage from "./ProductImage";
import { categoryPath } from "@/lib/categories";
import type { Product } from "@/lib/types";

const SHORT: Record<string, string> = {
  "Kitchen Appliances": "Appliances",
  "Kitchen Tools": "Kitchen tools",
  "Kitchen Storage": "Sink organizers",
  "Home Cleaning": "Cleaning",
  "Health & Care": "Health & care",
  Skincare: "Skincare",
};

/** Title with one word on a green highlight, like "Skincare & hair care". */
function Title({ text, highlight }: { text: string; highlight?: string }) {
  const h = highlight && text.includes(highlight) ? highlight : text.split(" ").slice(-1)[0];
  const i = text.lastIndexOf(h);
  return (
    <h1 className="text-[30px] font-bold leading-[1.15] tracking-tight text-ink sm:text-[40px]">
      {text.slice(0, i)}
      <span className="rounded-md bg-brand-100 px-2 box-decoration-clone">{h}</span>
      {text.slice(i + h.length)}
    </h1>
  );
}

/**
 * Collection page top: hero (text + big photo), "shop by category" tiles and the slanted trust strip.
 * Used by /shop and /category/<slug>.
 */
export default function CollectionTop({
  crumb,
  title,
  highlight,
  intro,
  heroImage,
  heroAlt,
  all,
  active,
  sold = {},
}: {
  crumb: string;
  title: string;
  highlight?: string;
  intro: string;
  heroImage?: string;
  heroAlt: string;
  all: Product[];
  active?: string; // category name, undefined = all
  sold?: Record<string, number>; // orders this week, to pick each tile's best-selling photo
}) {
  // one tile per category, with that category's first single product photo
  const cats = Array.from(new Set(all.map((p) => p.category))).map((name) => {
    const inCat = all.filter((p) => p.category === name);
    const singles = inCat.filter((p) => !(p.components || []).length && p.images[0]);
    const best = [...singles].sort((a, b) => (sold[b.id] || 0) - (sold[a.id] || 0) || Number(b.is_featured) - Number(a.is_featured))[0];
    const pic = (best || inCat[0])?.images[0];
    return { name, pic, count: inCat.length };
  });

  return (
    <>
      <section className="bg-cream">
        <div className="container-x grid items-center gap-6 py-6 sm:py-8 lg:grid-cols-[1fr_1fr] lg:gap-12">
          <div>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12.5px] text-ink/55">
              <Link href="/" aria-label="Home" className="hover:text-ink"><Home className="h-3.5 w-3.5" /></Link>
              <span>/</span>
              <Link href="/shop" className="hover:text-ink">Shop</Link>
              <span>/</span>
              <span className="text-ink/80">{crumb}</span>
            </nav>
            <div className="mt-4"><Title text={title} highlight={highlight} /></div>
            <p className="mt-4 max-w-xl text-[14.5px] leading-relaxed text-ink/65 sm:text-[15px]">{intro}</p>
          </div>
          {heroImage && (
            <div className="relative hidden h-[340px] overflow-hidden rounded-2xl bg-gradient-to-br from-brand-50 via-white to-accent-50 lg:block">
              <div className="absolute -left-10 -top-10 h-48 w-48 rounded-full bg-brand-100/70" />
              <div className="absolute -bottom-12 -right-8 h-56 w-56 rounded-full bg-accent-100/70" />
              <div className="absolute inset-3 mix-blend-multiply">
                <ProductImage src={heroImage} alt={heroAlt} sizes="560px" priority />
              </div>
            </div>
          )}
        </div>

        {/* shop by category */}
        <div className="container-x pb-8">
          <ul className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 lg:grid-cols-6 sm:overflow-visible sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {cats.map((c) => {
              const on = c.name === active;
              return (
                <li key={c.name} className="w-[38%] shrink-0 sm:w-auto">
                  <Link href={categoryPath(c.name)} className="group block">
                    <span className={`relative block aspect-[6/5] overflow-hidden rounded-xl bg-white ring-2 transition ${on ? "ring-brand-600" : "ring-transparent group-hover:ring-brand-200"}`}>
                      {c.pic && <ProductImage src={c.pic} alt={c.name} sizes="(max-width: 640px) 40vw, 20vw" />}
                    </span>
                    <span className={`mt-2 block text-[13.5px] font-semibold sm:text-[14.5px] ${on ? "text-brand-600" : "text-ink"}`}>
                      {SHORT[c.name] || c.name}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* slanted trust strip */}
      <div className="relative z-10 -my-3 overflow-hidden py-3">
        <div className="-rotate-[1.2deg] bg-brand-100">
          <ul className="container-x flex gap-7 overflow-x-auto py-3.5 text-[13.5px] font-semibold text-brand-700 sm:justify-between sm:gap-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {[
              { I: Truck, t: "Free delivery" },
              { I: Banknote, t: "Cash on delivery" },
              { I: PackageOpen, t: "Open & check first" },
              { I: RefreshCw, t: "7-day replacement" },
              { I: Tags, t: "Buy 2, save Rs 300" },
            ].map(({ I, t }) => (
              <li key={t} className="flex shrink-0 items-center gap-2"><I className="h-5 w-5" strokeWidth={1.7} /> {t}</li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
