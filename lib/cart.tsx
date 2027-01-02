"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { CartItem, Product } from "./types";
import { cartSavings, shippingFor, type ComboDef } from "./config";
import { track } from "./analytics";
import { startOffer } from "./flash";

const KEY = "homecart.cart.v1";

interface CartCtx {
  items: CartItem[];
  ready: boolean;
  count: number;
  subtotal: number;
  bundle: number;
  combo: number;
  shipping: number;
  total: number;
  drawerOpen: boolean;
  setDrawerOpen: (v: boolean) => void;
  add: (p: Product, qty?: number, openDrawer?: boolean) => void;
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const Ctx = createContext<CartCtx | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [combos, setCombos] = useState<ComboDef[]>([]);
  const [categories, setCategories] = useState<Record<string, string | null>>({}); // for carts saved before items carried their category

  // Active combo deals (for the automatic combo price when both items are in the cart)
  useEffect(() => {
    createClient()
      .from("products")
      .select("id, price, components")
      .eq("is_active", true)
      .not("components", "is", null)
      .then(({ data }) => setCombos((data || []).map((c) => ({ id: c.id, price: Number(c.price), components: c.components || [] }))), () => {});
    createClient()
      .from("products")
      .select("id, category, bundle_save, bundle4_price")
      .eq("is_active", true)
      .then(({ data }) => {
        setCategories(Object.fromEntries((data || []).map((p) => [p.id as string, (p.category as string) ?? null])));
        // carts saved earlier may hold an old "Buy 2" saving; the order always uses the product's current one
        const deal = new Map((data || []).map((p) => [p.id as string, { s: Number(p.bundle_save || 0), b4: Number(p.bundle4_price || 0) || null }]));
        setItems((prev) => prev.map((i) => {
          const d = deal.get(i.product_id);
          return d && (d.s !== Number(i.bundle_save || 0) || d.b4 !== (Number(i.bundle4_price || 0) || null)) ? { ...i, bundle_save: d.s, bundle4_price: d.b4 } : i;
        }));
      }, () => {});
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setItems(JSON.parse(raw));
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch {}
  }, [items, ready]);

  const add = useCallback((p: Product, qty = 1, openDrawer = true) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.product_id === p.id);
      const max = p.stock > 0 ? Math.max(1, Math.min(p.stock, 20)) : 20; // stock 0 = backorder, still orderable
      if (existing) {
        return prev.map((i) =>
          i.product_id === p.id ? { ...i, quantity: Math.min(i.quantity + qty, max), stock: p.stock, price: Number(p.price), bundle_save: Number(p.bundle_save || 0), bundle4_price: Number(p.bundle4_price || 0) || null, category: p.category ?? null } : i,
        );
      }
      return [
        ...prev,
        {
          product_id: p.id,
          slug: p.slug,
          name: p.name,
          price: Number(p.price),
          image: p.images[0] || null,
          quantity: Math.min(qty, max),
          stock: p.stock,
          bundle_save: Number(p.bundle_save || 0),
          bundle4_price: Number(p.bundle4_price || 0) || null,
          category: p.category ?? null,
        },
      ];
    });
    track.addToCart(p, qty);
    void startOffer("cart"); // extra 10% if they order within 1 minute
    if (openDrawer) setDrawerOpen(true);
  }, []);

  const setQty = useCallback((productId: string, qty: number) => {
    setItems((prev) =>
      prev.map((i) =>
        i.product_id === productId ? { ...i, quantity: Math.max(1, Math.min(qty, Math.min((i.stock || 0) > 0 ? i.stock! : 20, 20))) } : i,
      ),
    );
  }, []);

  const remove = useCallback((productId: string) => {
    setItems((prev) => {
      const item = prev.find((i) => i.product_id === productId);
      if (item) track.removeFromCart(item);
      return prev.filter((i) => i.product_id !== productId);
    });
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(() => {
    const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
    const { bundle, combo } = cartSavings(items, combos);
    const shipping = shippingFor(items.map((i) => (i.category !== undefined ? i.category : categories[i.product_id])));
    return {
      items,
      ready,
      count: items.reduce((s, i) => s + i.quantity, 0),
      subtotal,
      bundle,
      combo,
      shipping,
      total: subtotal - bundle - combo + shipping,
      drawerOpen,
      setDrawerOpen,
      add,
      setQty,
      remove,
      clear,
    };
  }, [items, combos, categories, ready, drawerOpen, add, setQty, remove, clear]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
