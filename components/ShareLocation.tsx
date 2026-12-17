"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Optional "share my location" for the order forms. Uses only the browser's geolocation API (no map library):
 * asks for permission on the tap, never on page load. The result goes into hidden inputs, so the form's
 * FormData (order + abandoned-lead saving) picks it up. The order never waits for it.
 */
export type GeoFix = { lat: number; lng: number; accuracy: number };

type State = { kind: "idle" | "asking" } | { kind: "ok"; fix: GeoFix } | { kind: "fail"; msg: string };

const FAIL: Record<number, string> = {
  1: "Location ki ijazat nahi mili — koi baat nahi, bas address poora likh dein.",
  2: "Location nahi mil saki — dobara try karein ya address poora likh dein.",
  3: "Location aane mein der ho gayi — dobara try karein ya address poora likh dein.",
};

// Google "plus code" (Open Location Code, 10 digits ≈ 14 m), worked out on the phone: riders can type it in Google Maps
const OLC = "23456789CFGHJMPQRVWX";
export function plusCode(lat: number, lng: number) {
  let la = Math.min(Math.floor((lat + 90) * 8000), 180 * 8000 - 1);
  let lo = Math.floor((((lng + 180) % 360) + 360) % 360 * 8000);
  let code = "";
  for (const [i, d] of [160000, 8000, 400, 20, 1].entries()) {
    code += OLC[Math.floor(la / d)] + OLC[Math.floor(lo / d)];
    la %= d; lo %= d;
    if (i === 3) code += "+";
  }
  return code;
}

// street / area from OpenStreetMap (free, one lookup per tap); the city has its own field
async function lookUp(lat: number, lng: number): Promise<{ area: string; cities: string[] }> {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 5000);
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=en&lat=${lat}&lon=${lng}`, { signal: ctl.signal });
    clearTimeout(t);
    const a = (await r.json())?.address || {};
    const road = [a.house_number, a.road].filter(Boolean).join(" ");
    const parts = [road, a.neighbourhood, a.quarter, a.residential, a.hamlet, a.village, a.suburb, a.city_district]
      .filter((x): x is string => !!x && !/^\d+$/.test(x));
    const cities = [a.city, a.town, a.village, a.municipality, a.county, a.state_district].filter((x): x is string => !!x);
    return { area: [...new Set(parts)].slice(0, 3).join(", "), cities };
  } catch { return { area: "", cities: [] }; }
}

// City box: only when empty, and only with a name from the form's own city list (the courier's names)
const plain = (c: string) => c.toLowerCase().replace(/\b(division|district|tehsil|city|cantt?|cantonment|saddar)\b/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
function fillCity(form: HTMLFormElement | null | undefined, cities: string[]) {
  const box = form?.querySelector<HTMLInputElement>("input[name=city]");
  if (!box || box.value.trim() || !cities.length) return;
  const options = [...(box.list?.options || [])].map((o) => o.value).filter(Boolean);
  let pick = "";
  for (const c of cities.map(plain).filter((c) => c.length >= 3)) {
    pick = options.find((o) => plain(o) === c) || options.find((o) => plain(o).length >= 4 && (c.startsWith(plain(o) + " ") || plain(o).startsWith(c + " "))) || "";
    if (pick) break;
  }
  if (!pick) return;
  setValue(box, pick);
}

function setValue(box: HTMLInputElement, v: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(box, v);
  box.dispatchEvent(new Event("input", { bubbles: true })); // React + abandoned-lead save see the new text
  box.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); // re-checks hints / errors
}

// Put the location into the form's address box: fill it when empty, otherwise add what's missing at the end.
// "empty" = the box was empty: the cursor goes to the start so the customer types house # / gali in front.
type Filled = false | "added" | "empty";
function fillAddress(box: HTMLInputElement | null, area: string, code: string): Filled {
  if (!box) return false;
  const cur = box.value.trim();
  if (cur.includes(code)) return false;
  const missing = area && !cur.toLowerCase().includes(area.split(",")[0].toLowerCase()) ? area : "";
  const add = [missing, `Google Map: ${code}`].filter(Boolean).join(", ");
  if (cur) { setValue(box, `${cur.replace(/[,\s]+$/, "")}, ${add}`); return "added"; }
  setValue(box, add);
  box.dataset.geoFill = add;
  if (!box.dataset.geoJoin) {
    // "House 12 Gali 3" typed in front → "House 12 Gali 3, <filled text>" when they leave the box
    box.dataset.geoJoin = "1";
    box.addEventListener("blur", () => {
      const fill = box.dataset.geoFill || "";
      const v = box.value;
      if (!fill || !v.endsWith(fill)) return;
      const front = v.slice(0, -fill.length);
      if (front.trim() && !/[,\s]$/.test(front)) setValue(box, `${front}, ${fill}`);
      else if (front.trim() && /\S\s+$/.test(front) && !/,\s*$/.test(front)) setValue(box, `${front.trimEnd()}, ${fill}`);
    });
  }
  box.focus({ preventScroll: true });
  box.setSelectionRange(0, 0);
  box.scrollLeft = 0;
  return "empty";
}

export default function ShareLocation({ onFix }: { onFix?: (fix: GeoFix | null) => void }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [filled, setFilled] = useState<Filled>(false);
  const root = useRef<HTMLDivElement>(null);
  const fix = state.kind === "ok" ? state.fix : null;
  // tell the form after render, so the hidden inputs already hold the new values (abandoned-lead save reads them)
  const cb = useRef(onFix);
  cb.current = onFix;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    cb.current?.(fix);
  }, [fix]);

  const ask = () => {
    if (!("geolocation" in navigator)) {
      setState({ kind: "fail", msg: "Is browser mein location nahi chalti — address poora likh dein." });
      return;
    }
    setState({ kind: "asking" });
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const f = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) };
        setState({ kind: "ok", fix: f });
        if (f.accuracy <= 500) {
          const form = root.current?.closest("form");
          const box = form?.querySelector<HTMLInputElement>("input[name=address]") ?? null;
          lookUp(f.lat, f.lng).then(({ area, cities }) => {
            fillCity(form, cities);
            setFilled(fillAddress(box, area, plusCode(f.lat, f.lng)));
          });
        }
      },
      (e) => setState({ kind: "fail", msg: FAIL[e.code] || FAIL[2] }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  const clear = () => { setState({ kind: "idle" }); setFilled(false); };

  return (
    <div ref={root} className="mb-3 text-[12.5px]">
      <input type="hidden" name="geo_lat" value={fix ? fix.lat.toFixed(6) : ""} />
      <input type="hidden" name="geo_lng" value={fix ? fix.lng.toFixed(6) : ""} />
      <input type="hidden" name="geo_accuracy" value={fix ? String(fix.accuracy) : ""} />
      {fix ? (
        <p className="font-medium text-leaf-600" role="status">
          ✓ Location add ho gayi (±{fix.accuracy} m){" "}
          <button type="button" onClick={clear} className="ml-1 font-normal text-ink/50 underline">hatayein</button>
        </p>
      ) : (
        <button type="button" onClick={ask} disabled={state.kind === "asking"}
          className="flex w-full items-center gap-3 rounded-xl border-2 border-dashed border-accent-400 bg-accent-50 px-3.5 py-3 text-left transition active:scale-[0.99] hover:bg-accent-100 disabled:opacity-70">
          <span className="text-2xl leading-none" aria-hidden>📍</span>
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold text-accent-700">
              {state.kind === "asking" ? "Location li ja rahi hai…" : "Apni current location add karein"}
            </span>
            <span className="block text-[12.5px] text-ink/60">Shehar aur address khud likh jayega · rider ko ghar dhoondne mein asaani</span>
          </span>
        </button>
      )}
      {fix && filled === "empty" && (
        <p className="mt-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[13px] font-medium text-amber-800">
          ✍️ Address ke shuru mein ghar # / gali likh dein <span className="font-normal text-amber-700">(jaise: House 12, Gali 3)</span>
        </p>
      )}
      {fix && filled === "added" && <p className="mt-0.5 text-ink/60">Location address mein add ho gayi — ghar # / gali check kar lein.</p>}
      {state.kind === "fail" && <p className="mt-1 text-ink/60" role="status">{state.msg}</p>}
    </div>
  );
}

// Address completeness: a house/street/mohalla/block number or a landmark (Roman Urdu, English or Urdu script)
const HAS_DETAIL =
  /[0-9۰-۹]|\b(h\s*#|h\.?\s*no|house|ghar|makan|street|st|gali|galli|mohalla|mohallah|muhalla|block|sector|phase|colony|town|society|plot|flat|apartment|floor|chak|village|gaon|goth|basti|near|nazd|nazdeek|qareeb|opposite|samne|masjid|mosque|school|college|hospital|shop|dukan|dukaan|store|chowk|chowrangi|road|rd|bazar|bazaar|market|stop|adda|park|tower|plaza|post office|dakhana|dak khana)\b|مکان|گھر|گلی|محلہ|بلاک|سیکٹر|کالونی|ٹاؤن|چک|گاؤں|بستی|نزد|قریب|مسجد|سکول|اسکول|ہسپتال|دکان|چوک|روڈ|بازار|مارکیٹ|اڈہ|ڈاکخانہ/i;

/** True when the address is very short or has no number / street / landmark — shown as a soft hint only. */
export function addressLooksThin(address: string) {
  const a = address.trim();
  return a.length < 15 || !HAS_DETAIL.test(a);
}
