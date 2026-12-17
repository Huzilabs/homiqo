"use client";
import { useState } from "react";
import { Check, Copy, LoaderCircle, MapPin } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/** Customer's shared location (from the order form): Google Maps link, copy for WhatsApp, optional area lookup. */
export const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`;

const letters = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

export default function OrderLocation({
  id,
  lat,
  lng,
  accuracy,
  geoAddress,
  city,
  compact = false,
}: {
  id: string;
  lat: number;
  lng: number;
  accuracy: number | null;
  geoAddress?: string | null;
  city?: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [area, setArea] = useState(geoAddress || null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const url = mapsLink(lat, lng);
  const acc = accuracy != null ? ` ±${Math.round(accuracy)} m` : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt("Copy the location link:", url);
    }
  };

  // One OpenStreetMap (Nominatim) lookup on click, admin only; the result is saved in orders.geo_address.
  const lookup = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&accept-language=en&lat=${lat}&lon=${lng}`);
      const j = (await r.json()) as { display_name?: string };
      if (!r.ok || !j.display_name) throw new Error("No area found");
      const text = j.display_name.slice(0, 300);
      setArea(text);
      await createClient().from("orders").update({ geo_address: text }).eq("id", id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lookup failed");
    } finally {
      setBusy(false);
    }
  };

  const typedCity = letters(city?.split(/[\s,]/)[0] || "");
  const cityMismatch = !!area && typedCity.length >= 4 && !letters(area).includes(typedCity);

  if (compact) {
    return (
      <span className="mt-1 inline-flex items-center gap-1.5 text-[11px]">
        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-medium text-brand-700 hover:underline">
          <MapPin className="h-3 w-3" /> Map{acc}
        </a>
        <button type="button" onClick={copy} aria-label="Copy location link" className="text-gray-500 hover:text-ink">
          {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
        </button>
      </span>
    );
  }

  return (
    <div className="text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 border border-brand-200 bg-brand-50 px-2.5 py-1 font-medium text-brand-700 hover:underline">
          📍 Map{acc}
        </a>
        <button type="button" onClick={copy} className="inline-flex items-center gap-1 border border-ink/15 px-2.5 py-1 text-gray-700 hover:border-ink/40">
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy location"}
        </button>
        {!area && (
          <button type="button" onClick={lookup} disabled={busy} className="inline-flex items-center gap-1 border border-ink/15 px-2.5 py-1 text-gray-700 hover:border-ink/40 disabled:opacity-60">
            {busy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />} Find area
          </button>
        )}
      </div>
      {accuracy != null && accuracy > 500 && <p className="mt-1 text-xs text-amber-700">Rough location (±{Math.round(accuracy)} m) — use the address first.</p>}
      {area && <p className="mt-1 text-xs text-gray-600">Area (approx.): {area}</p>}
      {cityMismatch && <p className="mt-1 text-xs font-medium text-amber-700">⚠ The typed city “{city}” is not in this area — check with the customer before booking.</p>}
      {err && <p className="mt-1 text-xs text-rose-600">{err}</p>}
    </div>
  );
}
