/**
 * Category landing pages (/category/<slug>).
 * Copy is written for real shoppers and only describes what the store actually sells —
 * keep it accurate when products change.
 */
export interface CategoryInfo {
  name: string; // must match products.category
  slug: string;
  title: string; // <title> (brand suffix is added by the layout template)
  description: string; // meta description, ≤ ~155 chars
  h1: string;
  highlight?: string; // word(s) of h1 shown on a green highlight
  intro: string;
  /** Designed hero: badge, headline, subtitle and icons are real HTML; only the photo is an image. */
  banner?: HeroBanner;
  tile?: string; // square picture for "Shop by category" (made from the hero photo)
  sections: { heading: string; body: string }[];
}

export type HeroIcon = "droplet" | "sparkles" | "shield" | "sprout" | "sun" | "drain" | "tool" | "tidy" | "battery" | "plug" | "slice" | "car" | "feather" | "leaf";
export interface HeroBanner {
  /** "split": text left, photo right · "bg": the photo fills the hero (its left side is clear wall) and the text sits on it */
  layout?: "split" | "bg";
  compact?: boolean; // smaller headline, for wide/short photos with little free wall (shop banner)
  photo: { src: string; w: number; h: number };
  badge: string;
  title: string; // "\n" = line break
  subtitle: string;
  features?: { icon: HeroIcon; label: string }[];
}

export const CATEGORIES: CategoryInfo[] = [
  {
    name: "Kitchen Appliances",
    slug: "kitchen-appliances",
    tile: "/products/tile-appliances.jpg",
    banner: {
      layout: "bg",
      photo: { src: "/products/hero-appliances.jpg", w: 1774, h: 887 },
      badge: "Kitchen appliances",
      title: "Kitchen\nAppliances",
      subtitle: "Small helpers. Easier everyday cooking.",
      features: [
        { icon: "battery", label: "USB rechargeable" },
        { icon: "plug", label: "No socket needed" },
        { icon: "sparkles", label: "Small & compact" },
      ],
    },
    highlight: "appliances",
    title: "Kitchen Appliances in Pakistan — Electric Choppers & Coffee Beaters",
    description:
      "Shop compact kitchen appliances in Pakistan: rechargeable electric choppers and coffee beaters / milk frothers. Cash on delivery nationwide.",
    h1: "Small kitchen appliances",
    intro:
      "Compact, rechargeable helpers for everyday desi cooking — chop garlic, onion and chillies in seconds, or whip up frothy coffee without a bulky machine.",
    sections: [
      {
        heading: "Cordless and rechargeable",
        body: "Our electric appliances charge with a cable and work without a socket, so you can use them anywhere in the kitchen — including during load-shedding.",
      },
      {
        heading: "Choosing the right one",
        body: "Pick an electric chopper if you prepare garlic, ginger, onion, chillies or small portions of qeema every day. Pick a coffee beater / milk frother for cappuccinos, phenti hui coffee, beaten eggs and shakes.",
      },
    ],
  },
  {
    name: "Kitchen Tools",
    slug: "kitchen-tools",
    tile: "/products/tile-tools.jpg",
    banner: {
      layout: "bg",
      photo: { src: "/products/hero-tools.jpg", w: 1774, h: 887 },
      badge: "Kitchen tools",
      title: "Kitchen\nTools",
      subtitle: "Make every prep feel effortless.",
      features: [
        { icon: "slice", label: "Even dicing & slicing" },
        { icon: "leaf", label: "No electricity needed" },
      ],
    },
    highlight: "faster prep",
    title: "Kitchen Tools in Pakistan — Vegetable Choppers, Slicers & Knife Sharpeners",
    description:
      "Buy vegetable choppers, mandoline slicers and knife sharpeners online in Pakistan. Faster, safer food prep. Cash on delivery & 7-day returns.",
    h1: "Kitchen tools for faster prep",
    intro:
      "Manual tools that take the slow, repetitive work out of cooking — even dicing, thin slicing and sharp knives, without electricity.",
    sections: [
      {
        heading: "Vegetable choppers vs slicers",
        body: "A press-down vegetable chopper dices onions, tomatoes and fruit into even cubes and collects them in a container. A mandoline slicer is better for thin, uniform slices, chips, julienne and grating.",
      },
      {
        heading: "Keep your knives sharp",
        body: "A dull knife slips instead of cutting. A 3-stage knife sharpener restores the edge at home in under a minute.",
      },
    ],
  },
  {
    name: "Kitchen Storage",
    slug: "kitchen-storage",
    tile: "/products/tile-storage.jpg",
    banner: {
      layout: "bg",
      photo: { src: "/products/hero-storage-v2.jpg", w: 1774, h: 887 },
      badge: "Kitchen storage",
      title: "Kitchen\nStorage",
      subtitle: "A place for everything. A calmer kitchen.",
      features: [
        { icon: "drain", label: "Drains into the sink" },
        { icon: "tool", label: "No drilling needed" },
        { icon: "tidy", label: "Dry, tidy counter" },
      ],
    },
    highlight: "organizers",
    title: "Kitchen Sink Organizers & Sink Racks in Pakistan",
    description:
      "Kitchen sink organizers, sink racks and sponge holders that keep your counter dry and tidy. Order online in Pakistan with cash on delivery.",
    h1: "Kitchen sink organizers & racks",
    intro:
      "The area around the sink is the busiest spot in most kitchens. These organizers give sponges, soap and brushes a home and let water drain straight back into the sink.",
    sections: [
      {
        heading: "Counter caddy or faucet rack?",
        body: "A sink organizer sits on the counter and holds soap, sponge and brush with a drip tray. A faucet sink rack clamps onto the tap, saving counter space and draining directly into the sink — no drilling needed.",
      },
    ],
  },
  {
    name: "Home Cleaning",
    slug: "home-cleaning",
    tile: "/products/tile-cleaning.jpg",
    banner: {
      layout: "bg",
      photo: { src: "/products/hero-cleaning.jpg", w: 1774, h: 887 },
      badge: "Home cleaning",
      title: "Home\nCleaning",
      subtitle: "A cleaner space, made effortless.",
      features: [
        { icon: "battery", label: "Cordless & rechargeable" },
        { icon: "car", label: "Car & home" },
        { icon: "feather", label: "Light & handy" },
      ],
    },
    highlight: "cleaning",
    title: "Cordless Handheld Vacuum Cleaners in Pakistan — Car & Home",
    description:
      "Cordless handheld vacuum cleaners for car seats, sofas and quick clean-ups. USB rechargeable. Buy online in Pakistan with cash on delivery.",
    h1: "Home cleaning",
    intro:
      "Quick clean-ups without hunting for a socket — lightweight, rechargeable cleaning tools for the home and the car.",
    sections: [
      {
        heading: "Why a handheld vacuum?",
        body: "A full-size vacuum is overkill for crumbs, dust and pet hair on sofas, car seats and keyboards. A cordless handheld vacuum is always ready and works where there is no plug point.",
      },
    ],
  },
  {
    name: "Skincare",
    slug: "skincare",
    tile: "/products/tile-skincare.jpg",
    banner: {
      photo: { src: "/products/skincare-hero-photo.jpg", w: 1155, h: 819 },
      badge: "Skincare collection",
      title: "Complete\nSkincare Range",
      subtitle: "Dermatologist-inspired care for clear, healthy and confident skin.",
      features: [
        { icon: "droplet", label: "Deep cleansing" },
        { icon: "sparkles", label: "Brightening & even tone" },
        { icon: "shield", label: "Acne & spot care" },
        { icon: "sprout", label: "Hair fall control" },
        { icon: "sun", label: "High sun protection" },
      ],
    },
    highlight: "Skincare",
    title: "Skincare in Pakistan — Sunblock, Melasma Cream, Face Wash & Hair Fall Shampoo",
    description:
      "Neutec sunblock SPF 100, Miracle anti melasma cream, acne & brightening face wash and Folli-Grow hair fall shampoo. Cash on delivery in Pakistan.",
    h1: "Skincare & hair care",
    intro:
      "Everyday care for face, skin and hair — sun protection, help with dark spots and acne, and an anti-hair fall shampoo. Delivered free with cash on delivery.",
    sections: [
      {
        heading: "For dark spots and melasma",
        body: "Use Miracle Anti Melasma Cream on the spots and Forsvar SPF 100 sunblock every day. Sun exposure makes dark spots darker, so the two work best together.",
      },
      {
        heading: "Which face wash?",
        body: "Choose Miracle Anti Acne Face Wash for oily skin and pimples, or Ragazza Brightening Face Wash for a dull, uneven skin tone.",
      },
    ],
  },
];

export const slugifyCategory = (name: string) =>
  name.toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Known copy for a category, or a sensible generic entry for a new one added in admin. */
export function categoryInfo(name: string): CategoryInfo {
  return (
    CATEGORIES.find((c) => c.name === name) || {
      name,
      slug: slugifyCategory(name),
      title: `${name} — Buy Online in Pakistan`,
      description: `Shop ${name.toLowerCase()} online in Pakistan. Cash on delivery nationwide, 2–5 day delivery and 7-day returns.`,
      h1: name,
      intro: `Browse our ${name.toLowerCase()} range, delivered across Pakistan with cash on delivery.`,
      sections: [],
    }
  );
}

export const categoryPath = (name: string) => `/category/${categoryInfo(name).slug}`;
