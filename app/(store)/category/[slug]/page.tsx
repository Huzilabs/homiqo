import { freeDelivery } from "@/lib/config";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CollectionGrid from "@/components/CollectionGrid";
import CollectionTop from "@/components/CollectionTop";
import { recentOrderCounts } from "@/lib/recent";
import { getReviewSummaries } from "@/lib/reviews";
import TrackItemList from "@/components/TrackItemList";
import { getProducts } from "@/lib/products";
import { categoryInfo, categoryPath } from "@/lib/categories";
import { abs, breadcrumbJsonLd, ld } from "@/lib/seo";

// Static, edge-cached; refreshed when products change (see /api/revalidate) or every 3 hours
export const revalidate = 10800;

type Params = Promise<{ slug: string }>;

async function load(slug: string) {
  const products = await getProducts();
  const names = Array.from(new Set(products.map((p) => p.category)));
  const name = names.find((n) => categoryInfo(n).slug === slug);
  if (!name) return null;
  return { info: categoryInfo(name), all: products, products: products.filter((p) => p.category === name), others: names.filter((n) => n !== name) };
}

export async function generateStaticParams() {
  const products = await getProducts();
  return Array.from(new Set(products.map((p) => categoryInfo(p.category).slug))).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) return { title: "Category not found", robots: { index: false } };
  const { info, products } = data;
  const path = `/category/${info.slug}`;
  return {
    title: info.title,
    description: info.description,
    alternates: { canonical: path },
    openGraph: {
      url: path,
      title: info.title,
      description: info.description,
      images: products.slice(0, 1).flatMap((p) => p.images.slice(0, 1)).map((u) => ({ url: abs(u), alt: info.h1 })),
    },
  };
}

export default async function CategoryPage({ params }: { params: Params }) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) notFound();
  const { info, products, others } = data;
  const [sold, ratings] = await Promise.all([recentOrderCounts(), getReviewSummaries()]);
  // hero photo: a featured single product, else the first single product
  const singles = products.filter((p) => !(p.components || []).length && p.images[0]);
  const hero = singles.find((p) => p.is_featured) || singles[0] || products[0];
  const path = `/category/${info.slug}`;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: info.h1,
      description: info.description,
      url: abs(path),
      isPartOf: { "@id": `${abs("/")}#website` },
      mainEntity: {
        "@type": "ItemList",
        itemListElement: products.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: abs(`/product/${p.slug}`), name: p.name })),
      },
    },
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Shop", path: "/shop" },
      { name: info.name, path },
    ]),
  ];

  const saves = [...new Set(products.map((p) => Number(p.bundle_save || 0)).filter((n) => n > 0))];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(jsonLd)} />
      <TrackItemList listId={info.slug} listName={info.name} products={products} />

      {products.length > 0 && !products.some((p) => freeDelivery(p.category)) && <span data-paid-delivery hidden />}
      <CollectionTop
        crumb={info.name}
        title={info.h1}
        highlight={info.highlight}
        intro={info.intro}
        heroImage={hero?.images[0]}
        heroAlt={hero?.name || info.h1}
        banner={info.banner}
        freeShip={!products.length || products.some((p) => freeDelivery(p.category))}
        buy2={saves.length === 1 ? `Buy 2, save Rs ${saves[0]}` : undefined}
      />

      <div className="container-x pt-10">
        <CollectionGrid products={products} sold={sold} ratings={ratings} />
      </div>

      {info.sections.length > 0 && (
        <section className="container-x pt-24">
          <div className="grid gap-10 border-t border-ink/10 pt-14 lg:grid-cols-[1fr_2fr]">
            <h2 className="h-section">Buying guide</h2>
            <div className="space-y-8">
              {info.sections.map((s) => (
                <div key={s.heading}>
                  <h3 className="font-serif text-2xl font-medium text-ink">{s.heading}</h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-ink/70">{s.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {others.length > 0 && (
        <section className="container-x pt-20">
          <h2 className="eyebrow">Explore more categories</h2>
          <ul className="mt-5 flex flex-wrap gap-3">
            {others.map((n) => (
              <li key={n}>
                <Link href={categoryPath(n)} className="inline-block border border-ink/15 px-5 py-3 text-sm text-ink transition hover:border-ink">
                  {n}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/shop" className="inline-block border border-ink/15 px-5 py-3 text-sm text-ink transition hover:border-ink">All products</Link>
            </li>
          </ul>
        </section>
      )}
    </>
  );
}
