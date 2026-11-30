import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Archive, CookingPot, HeartPulse, Leaf, SprayCan, UtensilsCrossed } from "lucide-react";
import { categoryPath } from "@/lib/categories";

type Card = { name: string; desc: string; Icon: typeof Leaf; img: string; pos?: string; contain?: boolean };

/** Home "Shop by category": one big feature card + five smaller photo cards (bento grid). */
export default function CategoryBento({ present, healthImage }: { present: string[]; healthImage?: string }) {
  const big: Card = { name: "Kitchen Appliances", desc: "Time-saving appliances for a smarter kitchen.", Icon: CookingPot, img: "/products/hero-appliances.jpg" };
  const small: Card[] = [
    { name: "Kitchen Storage", desc: "Keep your sink area neat and organized.", Icon: Archive, img: "/products/hero-storage-v2.jpg", pos: "object-[78%_50%]" },
    { name: "Kitchen Tools", desc: "Handy tools for faster prep and easy cooking.", Icon: UtensilsCrossed, img: "/products/hero-tools.jpg", pos: "object-[80%_50%]" },
    { name: "Home Cleaning", desc: "Quick clean-ups for your home and car.", Icon: SprayCan, img: "/products/hero-cleaning.jpg", pos: "object-[70%_50%]" },
    { name: "Health & Care", desc: "Everyday care for your family's well-being.", Icon: HeartPulse, img: healthImage || "", contain: true },
    { name: "Skincare", desc: "Gentle care for healthy, glowing skin.", Icon: Leaf, img: "/products/skincare-hero-photo.jpg", pos: "object-[75%_50%]" },
  ].filter((c) => present.includes(c.name) && c.img);
  const top = small.slice(0, 2);
  const bottom = small.slice(2);

  const SmallCard = ({ c }: { c: Card }) => (
    <Link href={categoryPath(c.name)} className="group relative flex min-h-[190px] overflow-hidden rounded-2xl bg-[#FBF5EC] shadow-[0_8px_30px_-20px_rgba(14,42,40,.35)] ring-1 ring-ink/5 transition hover:-translate-y-0.5 hover:shadow-lg sm:min-h-[220px]">
      {c.contain ? (
        <span className="absolute inset-y-3 right-2 w-[48%] mix-blend-multiply">
          <Image src={c.img} alt={c.name} fill sizes="(max-width: 1024px) 50vw, 18vw" className="object-contain object-right" />
        </span>
      ) : (
        <Image src={c.img} alt={c.name} fill sizes="(max-width: 1024px) 100vw, 30vw" className={`object-cover transition duration-500 group-hover:scale-[1.03] ${c.pos || ""}`} />
      )}
      {/* soft cream wash on the left so the text reads cleanly */}
      <span aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#FBF5EC] via-[#FBF5EC]/85 to-transparent" />
      <span className="relative flex w-[66%] flex-col justify-center p-5 sm:w-[64%]">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#DCE8C2] text-[#1E5B3A]">
          <c.Icon className="h-5 w-5" strokeWidth={1.7} />
        </span>
        <span className="mt-3 text-[18px] font-bold leading-tight text-[#123A2C] lg:text-[19px]">{c.name}</span>
        <span className="mt-1 text-[13px] leading-snug text-ink/65">{c.desc}</span>
        <span className="mt-4 inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full border border-[#123A2C]/70 bg-white/70 px-4 py-1.5 text-[13px] font-semibold text-[#123A2C] transition group-hover:bg-[#123A2C] group-hover:text-white">
          Shop now <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </span>
    </Link>
  );

  return (
    <section className="container-x pt-20 sm:pt-24">
      <div className="text-center">
        <p className="flex items-center justify-center gap-4 text-[12px] font-bold uppercase tracking-[.26em] text-accent-600">
          <span aria-hidden className="h-px w-14 bg-accent-500/60" /> Shop by category <span aria-hidden className="h-px w-14 bg-accent-500/60" />
        </p>
        <h2 className="mt-3 font-serif text-[2rem] font-semibold leading-tight text-[#123A2C] sm:text-[2.8rem]">Find Your Home Essentials</h2>
        <p className="mt-2 text-[15px] text-ink/60 sm:text-[16px]">Smart, practical products for your kitchen, home and everyday life.</p>
      </div>

      <div className="mt-10 grid gap-4 lg:grid-cols-[0.9fr_2fr]">
        {present.includes(big.name) && (
          <Link href={categoryPath(big.name)} className="group relative flex min-h-[420px] overflow-hidden rounded-2xl bg-[#1E4D33] lg:min-h-0">
            <Image src={big.img} alt={big.name} fill sizes="(max-width: 1024px) 100vw, 32vw" className="object-cover object-[62%_60%] transition duration-500 group-hover:scale-[1.03]" />
            <span aria-hidden className="absolute inset-0 bg-gradient-to-b from-[#173F2A]/95 via-[#173F2A]/55 to-transparent" />
            <span className="relative flex w-full flex-col p-7">
              <span className="flex items-start justify-between gap-4">
                <span className="font-serif text-[2.4rem] font-semibold leading-[1] text-white sm:text-[2.8rem]">
                  Kitchen
                  <br />
                  Appliances
                </span>
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-white/60 text-white">
                  <big.Icon className="h-6 w-6" strokeWidth={1.5} />
                </span>
              </span>
              <span className="mt-3 max-w-[16rem] text-[15px] leading-snug text-white/85">{big.desc}</span>
              <span className="mt-5 inline-flex w-fit items-center gap-2 rounded-full bg-accent-500 px-6 py-2.5 text-[14px] font-bold text-white shadow-md transition group-hover:bg-accent-600">
                Shop now <ArrowRight className="h-4 w-4" />
              </span>
            </span>
          </Link>
        )}
        <div className="grid gap-4">
          {top.length > 0 && <div className="grid gap-4 sm:grid-cols-2">{top.map((c) => <SmallCard key={c.name} c={c} />)}</div>}
          {bottom.length > 0 && <div className="grid gap-4 sm:grid-cols-3">{bottom.map((c) => <SmallCard key={c.name} c={c} />)}</div>}
        </div>
      </div>
    </section>
  );
}
