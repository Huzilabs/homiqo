import Link from "next/link";
import { permanentRedirect } from "next/navigation";
import { categoryPath } from "@/lib/categories";
import TrackItemList from "@/components/TrackItemList";
import type { Metadata } from "next";
import CollectionGrid from "@/components/CollectionGrid";
import CollectionTop from "@/components/CollectionTop";
import { recentOrderCounts } from "@/lib/recent";
import { getReviewSummaries } from "@/lib/reviews";
import SetupNotice from "@/components/SetupNotice";
import { getProducts } from "@/lib/products";
import { supabaseConfigured } from "@/lib/supabase/server";
import { itemListJsonLd, ld } from "@/lib/seo";

type Params = Promise<{ category?: string; q?: string; sort?: string }>;

export async function generateMetadata({ searchParams }: { searchParams: Params }): Promise<Metadata> {
  const { category, q, sort } = await searchParams;
  if (q) return { title: `Search: ${q}`, robots: { index: false, follow: true } };
  const title = "Shop Kitchen Gadgets & Home Essentials Online in Pakistan";
  const description =
    "Browse all Homiqo products — vegetable choppers, electric choppers, coffee beaters, sink organizers, handheld vacuums and more. Cash on delivery across Pakistan.";
  const canonical = category ? categoryPath(category) : "/shop";
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { url: canonical, title, description },
    // sorted views are duplicates of the canonical listing
    ...(sort ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function ShopPage({ searchParams }: { searchParams: Params }) {
  if (!supabaseConfigured) return <SetupNotice />;
  const { category, q, sort } = await searchParams;
  // Old /shop?category=… links → the category's own page (permanent redirect)
  if (category && !q) permanentRedirect(categoryPath(category));
  const [products, all, sold, ratings] = await Promise.all([getProducts({ category, q, sort }), getProducts(), recentOrderCounts(), getReviewSummaries()]);
  const hero = all.find((p) => p.is_featured && !(p.components || []).length && p.images[0]) || all[0];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(itemListJsonLd(products))} />
      <TrackItemList listId={q ? "search" : "shop_all"} listName={q ? `Search: ${q}` : "Shop all"} products={products} />
      <CollectionTop
        crumb={q ? "Search" : "All products"}
        title={q ? `Results for “${q}”` : "All our products"}
        highlight={q ? `“${q}”` : "products"}
        intro="Kitchen gadgets, home helpers and skincare — every order ships free across Pakistan, and you pay cash when it arrives."
        heroImage={hero?.images[0]}
        heroAlt={hero?.name || "Homiqo products"}
        banner={q ? undefined : {
          layout: "bg",
          compact: true,
          photo: { src: "/products/hero-shop.jpg", w: 2000, h: 484 },
          badge: "The Homiqo collection",
          title: "Shop Our\nCollection",
          subtitle: "Explore smart, practical and modern essentials for your home.",
        }}
      />

      <div className="container-x pt-10">
        {products.length > 0 ? (
          <CollectionGrid products={products} sold={sold} ratings={ratings} initialSort={sort === "newest" || sort?.startsWith("price") ? sort : "best"} />
        ) : (
          <div className="py-24 text-center">
            <p className="font-serif text-3xl">Nothing found</p>
            <p className="mt-3 text-ink/60">Try a different search or category.</p>
            <Link href="/shop" className="btn-primary mt-8">View all products</Link>
          </div>
        )}
      </div>
    </>
  );
}
