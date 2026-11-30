import Image from "next/image";
import Link from "next/link";
import { Banknote, Home, PackageOpen, RefreshCw, Tags, Truck } from "lucide-react";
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
}: {
  crumb: string;
  title: string;
  highlight?: string;
  intro: string;
  heroImage?: string;
  heroAlt: string;
  banner?: { src: string; w: number; h: number }; // a designed full-width banner (has its own headline) instead of the text hero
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
  return (
    <>
      {banner ? (
        <section className="bg-cream">
          <div className="container-x pb-6 pt-4 sm:pb-8">
            {crumbs}
            <h1 className="sr-only">{title}</h1>
            <Image
              src={banner.src}
              alt={`${title} — ${intro}`}
              width={banner.w}
              height={banner.h}
              priority
              sizes="(max-width: 1280px) 100vw, 1240px"
              className="mt-3 h-auto w-full rounded-2xl"
            />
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
