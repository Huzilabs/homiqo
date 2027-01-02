"use client";
import { formatPrice } from "@/lib/format";

export const PICK_DEAL_EVENT = "hq:pick-deal";

/**
 * "Buy 3 + 1 FREE" strip above the product photos on phones, so the 4-pack deal is seen without scrolling
 * (owner, 2 Jan 2027). Tap = choose the 4-pack in the deal picker (ProductActions) and scroll to it.
 */
export default function DealStrip({ price, bundle4 }: { price: number; bundle4: number }) {
  const save = 4 * price - bundle4;
  if (!(bundle4 > 0) || save <= 0) return null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent(PICK_DEAL_EVENT, { detail: 4 }))}
      className="mb-2.5 flex w-full items-center gap-2.5 rounded-md bg-gradient-to-r from-accent-600 to-rose-600 px-3 py-2.5 text-left text-white shadow-md lg:hidden"
    >
      <span className="text-[22px] leading-none">🎁</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold leading-tight">Buy 3 + 1 FREE</span>
        <span className="block text-[12.5px] leading-tight text-white/90">
          4 for {formatPrice(bundle4)} · save {formatPrice(save)}
        </span>
      </span>
      <span className="shrink-0 rounded bg-white px-2.5 py-1.5 text-[12.5px] font-bold text-accent-700">Get deal →</span>
    </button>
  );
}
