"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { OFFER_POPUP_EVENT, readFlash, startOffer } from "@/lib/flash";

const MIN_STAY_MS = 8_000;

/**
 * "Don't leave" offer (owner, 2 Jan 2027): when a visitor tries to leave a product / cart / checkout page,
 * show an extra 10% off for 3 minutes (once per browser).
 * Desktop: the mouse heads for the tab bar / close button. Phone: the back button.
 */
export default function ExitIntentOffer() {
  const pathname = usePathname();
  const eligible = pathname.startsWith("/product/") || pathname === "/cart" || pathname === "/checkout";

  useEffect(() => {
    if (!eligible) return;
    try {
      if (localStorage.getItem("hq.offer.exit")) return;
    } catch {
      return;
    }
    const since = Date.now();
    let fired = false;
    let trapped = false;

    const fire = () => {
      if (fired || Date.now() - since < MIN_STAY_MS) return false;
      // not while an order form is open, and not if a 10% offer is already running
      if (document.querySelector('[role="dialog"]')) return false;
      const cur = readFlash();
      if (cur && (cur.pct ?? 5) >= 10 && new Date(cur.expires_at).getTime() > Date.now()) return false;
      fired = true;
      startOffer("exit").then((ok) => ok && window.dispatchEvent(new Event(OFFER_POPUP_EVENT)));
      return true;
    };

    const onMouseOut = (e: MouseEvent) => {
      if (!e.relatedTarget && e.clientY <= 5) fire();
    };
    document.addEventListener("mouseout", onMouseOut);

    // Phone back button: one extra history entry; pressing back shows the offer instead of leaving (only once)
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const arm = setTimeout(() => {
      if (!touch || fired) return;
      history.pushState({ ...(history.state || {}), hqExit: true }, ""); // keep Next.js router state
      trapped = true;
    }, MIN_STAY_MS);
    const onPop = () => {
      if (!trapped) return;
      trapped = false;
      if (!fire()) history.back(); // nothing to show: carry on leaving
    };
    window.addEventListener("popstate", onPop);

    return () => {
      document.removeEventListener("mouseout", onMouseOut);
      window.removeEventListener("popstate", onPop);
      clearTimeout(arm);
    };
  }, [eligible, pathname]);

  return null;
}
