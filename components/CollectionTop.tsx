import Image from "next/image";
import Link from "next/link";
import { BatteryCharging, Banknote, Car, Droplet, Droplets, Feather, Home, LayoutGrid, Leaf, PackageOpen, PlugZap, RefreshCw, ShieldCheck, Slice, Sparkles, Sprout, Sun, Tags, Truck, Wrench } from "lucide-react";
import type { HeroBanner } from "@/lib/categories";

import type { HeroIcon } from "@/lib/categories";

const HERO_ICONS: Record<HeroIcon, typeof Leaf> = { droplet: Droplet, sparkles: Sparkles, shield: ShieldCheck, sprout: Sprout, sun: Sun, drain: Droplets, tool: Wrench, tidy: LayoutGrid, battery: BatteryCharging, plug: PlugZap, slice: Slice, car: Car, feather: Feather, leaf: Leaf };
import ProductImage from "./ProductImage";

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
 * Collection page top: hero (text + big photo) and the slanted trust strip.
 * Used by /shop and /category/<slug>.
 */
export default function CollectionTop({
  crumb,
  title,
  highlight,
  intro,
  heroImage,
  heroAlt,
  banner,
  freeShip = true,
  buy2 = "Buy 2, save up to Rs 300",
}: {
  crumb: string;
  title: string;
  highlight?: string;
  intro: string;
  heroImage?: string;
  heroAlt: string;
  banner?: HeroBanner; // designed hero: HTML text + product photo
  freeShip?: boolean; // false on the skincare collection (Rs 250 delivery)
  buy2?: string; // "Buy 2" text; category pages pass the exact saving of their products
}) {
  const crumbs = (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12.5px] text-ink/55">
      <Link href="/" aria-label="Home" className="hover:text-ink"><Home className="h-3.5 w-3.5" /></Link>
      <span>/</span>
      <Link href="/shop" className="hover:text-ink">Shop</Link>
      <span>/</span>
      <span className="text-ink/80">{crumb}</span>
    </nav>
  );
  const heroText = banner ? (
    <>
      <span className="inline-flex items-center gap-2 rounded-full bg-[#DCE8C2] px-4 py-1.5 text-[12px] font-bold uppercase tracking-[.14em] text-[#2F4A23]">
        <Leaf className="h-4 w-4" strokeWidth={1.8} /> {banner.badge}
      </span>
      <h1 className={`mt-4 whitespace-pre-line font-serif font-semibold leading-[0.98] tracking-[-0.01em] text-[#1F3B2A] ${banner.compact ? "text-[42px] sm:text-[50px] lg:text-[54px]" : "text-[44px] sm:text-[58px] lg:text-[72px]"}`}>
        {banner.title}
      </h1>
      <svg viewBox="0 0 260 14" className="mt-3 h-3 w-48 text-[#8DAE4E] sm:w-60" aria-hidden>
        <path d="M2 10 C 70 1, 170 1, 258 8" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
      <p className={`mt-4 text-[16px] leading-relaxed text-ink/75 ${banner.compact ? "max-w-[340px] lg:text-[16px]" : "max-w-md sm:text-[19px]"}`}>{banner.subtitle}</p>
      {banner.features?.length ? (
        <ul className="mt-6 flex flex-wrap gap-x-1 gap-y-4">
          {banner.features.map((f, i) => {
            const I = HERO_ICONS[f.icon];
            return (
              <li key={f.label} className={`flex w-[88px] flex-col items-center text-center sm:w-[100px] ${i > 0 ? "sm:border-l sm:border-ink/10" : ""}`}>
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E3EDCB] text-[#2F4A23] sm:h-14 sm:w-14">
                  <I className="h-6 w-6" strokeWidth={1.6} />
                </span>
                <span className="mt-2 text-[12px] font-medium leading-tight text-ink/80 sm:text-[13px]">{f.label}</span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </>
  ) : null;
  return (
    <>
      {banner && banner.layout === "bg" ? (
        // the photo fills the hero; its left side is plain wall, the text sits there
        <section className="relative overflow-hidden bg-[#FDF3E6]">
          <div className="relative h-[230px] sm:h-[320px] lg:absolute lg:inset-0 lg:h-auto">
            <Image src={banner.photo.src} alt={`${banner.title.replace("\n", " ")} — Homiqo`} fill priority unoptimized className="object-cover object-[72%_50%] lg:object-right" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#FDF3E6] to-transparent lg:hidden" />
            <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-[42%] bg-gradient-to-r from-[#FBF1E3]/80 via-[#FBF1E3]/40 to-transparent lg:block" />
          </div>
          <div
            className="container-x relative lg:flex lg:min-h-[var(--hero-h)] lg:items-center"
            style={{ "--hero-h": `min(480px, ${((banner.photo.h / banner.photo.w) * 100).toFixed(2)}vw)` } as React.CSSProperties}
          >
            <div className="hidden lg:absolute lg:left-12 lg:top-6 lg:block">{crumbs}</div>
            <div className={`pb-8 pt-1 lg:py-12 ${banner.compact ? "lg:max-w-[380px] lg:pb-6 lg:pt-10" : "lg:max-w-[520px]"}`}>{heroText}</div>
          </div>
        </section>
      ) : banner ? (
        <section className="relative overflow-hidden bg-[#FDF3E6]">
          <div className="container-x relative grid items-center lg:min-h-[440px] lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
            {/* text */}
            <div className="relative z-10 order-2 pb-8 pt-2 lg:order-1 lg:py-10">
              <div className="mb-6 hidden lg:block">{crumbs}</div>
              {heroText}
            </div>
            {/* photo, fading into the background on its left edge */}
            <div className="relative order-1 -mx-5 sm:-mx-8 lg:order-2 lg:mx-0 lg:-mr-[calc(max(0px,(100vw-1320px)/2)+3rem)] lg:self-stretch">
              <div className="px-5 pt-3 sm:px-8 lg:hidden">{crumbs}</div>
              <div className="relative mt-3 aspect-[1155/819] lg:absolute lg:inset-0 lg:mt-0 lg:aspect-auto">
                <Image src={banner.photo.src} alt={`${banner.title.replace("\n", " ")} — Homiqo`} fill priority unoptimized className="object-cover object-left" />
                <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-16 bg-gradient-to-r from-[#FDF3E6] to-transparent lg:block" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#FDF3E6] to-transparent lg:hidden" />
              </div>
            </div>
          </div>
        </section>
      ) : (
      <section className="bg-cream">
        <div className="container-x grid items-center gap-6 py-6 sm:py-8 lg:pb-10 lg:grid-cols-[1fr_1fr] lg:gap-12">
          <div>
            {crumbs}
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
      </section>
      )}

      {/* slanted trust strip */}
      <div className="relative z-10 -my-3 overflow-hidden py-3">
        <div className="-rotate-[1.2deg] bg-brand-100">
          <ul className="container-x flex gap-7 overflow-x-auto py-3.5 text-[13.5px] font-semibold text-brand-700 sm:justify-between sm:gap-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {[
              { I: Truck, t: freeShip ? "Free delivery" : "2–5 day delivery" },
              { I: Banknote, t: "Cash on delivery" },
              { I: PackageOpen, t: "Open & check first" },
              { I: RefreshCw, t: "7-day replacement" },
              { I: Tags, t: buy2 },
            ].map(({ I, t }) => (
              <li key={t} className="flex shrink-0 items-center gap-2"><I className="h-5 w-5" strokeWidth={1.7} /> {t}</li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
