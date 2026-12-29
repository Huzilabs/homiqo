"use client";

import { useEffect, useState } from "react";

/** Review photo thumbnail; a tap opens it in a popup over the page (not a new tab). */
export default function ReviewPhoto({ src, alt, className = "h-28 w-28" }: { src: string; alt: string; className?: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-3 inline-block cursor-zoom-in" aria-label="View photo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} loading="lazy" className={`${className} object-cover`} />
      </button>
      {open && (
        <div role="dialog" aria-modal="true" onClick={() => setOpen(false)} className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4">
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-2xl leading-none text-white hover:bg-white/25">×</button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} onClick={(e) => e.stopPropagation()} className="max-h-[88vh] max-w-full rounded-lg object-contain shadow-2xl" />
        </div>
      )}
    </>
  );
}
