"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Banknote, Landmark, LoaderCircle, Lock } from "lucide-react";
import BankDetails from "@/components/BankDetails";
import ProductImage from "@/components/ProductImage";
import { ADDRESS_HINT } from "@/lib/address-check";
// location button loads with the form, not with the page (keeps the product page JS the same)
const loadLocation = () => import("@/components/ShareLocation");
const ShareLocation = lazy(loadLocation);
// address check from the same lazy file (already loading once the form is open); never blocks if it fails to load
const looksThin = (a: string) => loadLocation().then((m) => m.addressLooksThin(a), () => false);
import { useCart } from "@/lib/cart";
import { track } from "@/lib/analytics";
import { formatPrice } from "@/lib/format";
import { BANK, STORE, bankDiscount, flashDiscount } from "@/lib/config";
import { claimFlash, markFlashUsed, mmss, offerActive, offerPct, useFlashOffer } from "@/lib/flash";
import { createClient } from "@/lib/supabase/client";
import { clearLead, saveLead } from "@/lib/checkout-lead";
import { PK_MOBILE_PATTERN } from "@/lib/phone";
import { sendVisitEvent } from "@/lib/visits";

const POPULAR = ["Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Quetta", "Sialkot", "Gujranwala", "Hyderabad"];
const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export default function CheckoutPage() {
  const { items, ready, subtotal, bundle, combo, shipping: codShipping, clear } = useCart();
  const [payment, setPaymentState] = useState<"cod" | "bank_transfer">("cod");
  const setPayment = (p: "cod" | "bank_transfer") => {
    setPaymentState(p);
    track.addPaymentInfo(items, (p === "bank_transfer" ? subtotal - bankDiscount(subtotal) : subtotal) - bundle - combo + codShipping, p);
  };
  const isBank = payment === "bank_transfer";
  // Must match public.place_order(): bank transfer = 5% off products; delivery follows the normal rule
  const { offer, msLeft } = useFlashOffer();
  useEffect(() => {
    claimFlash(); // reached checkout: lock the Meta offer in if still within the 2 minutes
  }, []);
  const offerDiscount = offerActive(offer) ? flashDiscount(subtotal, offerPct(offer)) : 0;
  const discount = (isBank ? bankDiscount(subtotal) : 0) + offerDiscount + bundle + combo;
  const shipping = codShipping;
  const total = subtotal - discount + shipping;
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const placed = useRef(false);
  const [cities, setCities] = useState<string[]>(POPULAR);
  const [addrHint, setAddrHint] = useState(false); // soft "add house # / landmark" hint
  const [addrNudged, setAddrNudged] = useState(false); // the hint stops one submit at most, never more
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    createClient()
      .from("postex_cities")
      .select("name")
      .eq("is_delivery", true)
      .order("name")
      .then(({ data }) => {
        if (data?.length) setCities(Array.from(new Set([...POPULAR, ...data.map((c) => titleCase(c.name))])));
      });
  }, []);
  const tracked = useRef(false);
  const leadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onFormChange = (e: React.FormEvent<HTMLFormElement>) => {
    const form = e.currentTarget;
    if (leadTimer.current) clearTimeout(leadTimer.current);
    leadTimer.current = setTimeout(() => saveLead(form, items, subtotal), 1200);
  };

  useEffect(() => {
    if (ready && items.length && !tracked.current) {
      tracked.current = true;
      track.beginCheckout(items, subtotal);
    }
  }, [ready, items, subtotal]);

  useEffect(() => {
    if (ready && items.length === 0 && !placed.current) router.replace("/cart");
  }, [ready, items.length, router]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const customer: Record<string, string> = Object.fromEntries(
      ["customer_name", "phone", "email", "address", "city", "postal_code", "notes", "geo_lat", "geo_lng", "geo_accuracy"].map((k) => [k, String(f.get(k) || "").trim()]),
    );
    for (const k of ["geo_lat", "geo_lng", "geo_accuracy"]) if (!customer[k]) delete customer[k];
    // thin address (no house # / street / landmark): ask once, then let the order through
    if (!addrNudged && (await looksThin(customer.address))) {
      setAddrNudged(true);
      setAddrHint(true);
      sendVisitEvent("checkout_error", { label: "checkout: address hint" });
      formRef.current?.querySelector<HTMLInputElement>("[name=address]")?.focus();
      return;
    }
    customer.payment_method = payment;
    if (offer && offerActive(offer)) customer.flash_offer = offer.id;
    // Use the courier's spelling of the city when we can match it — but never block the order over it
    // (admin can pick the PostEx city when confirming)
    const norm = (v: string) => v.toLowerCase().replace(/[^a-z]/g, "");
    const typed = norm(String(customer.city));
    const match =
      cities.find((c) => norm(c) === typed) ||
      (typed.length >= 4 ? cities.find((c) => norm(c).startsWith(typed) || typed.startsWith(norm(c))) : undefined);
    customer.city = match || titleCase(String(customer.city).trim());
    setSubmitting(true);
    let data: { order_number: string; total: number; error?: string } | null = null;
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customer, items: items.map((i) => ({ product_id: i.product_id, quantity: i.quantity })) }),
      });
      data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not place your order. Please try again.");
    } catch (err) {
      setSubmitting(false);
      const msg = err instanceof Error ? err.message : "Could not place your order. Please try again.";
      setError(msg);
      sendVisitEvent("checkout_error", { label: msg });
      return;
    }
    const { order_number, total: serverTotal } = data!;
    placed.current = true;
    if (leadTimer.current) clearTimeout(leadTimer.current);
    clearLead();
    track.purchase(order_number, items, Number(serverTotal), shipping, payment);
    try {
      sessionStorage.setItem("homecart.lastOrder", JSON.stringify({ order_number, phone: customer.phone }));
    } catch {}
    clear();
    if (offer) markFlashUsed();
    router.push(`/order/${order_number}?phone=${encodeURIComponent(customer.phone)}`);
  }

  if (!ready || items.length === 0) return <div className="container-x py-20" />;

  return (
    <div className="container-x pb-32 pt-6 lg:py-10">
      {shipping > 0 && <span data-paid-delivery hidden />}
      <h1 className="font-serif text-3xl font-medium sm:text-5xl">Checkout</h1>

      {/* Mobile: order summary first, so people see what they're buying and the total */}
      <details className="card mt-4 lg:hidden" open>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4">
          <span className="flex min-w-0 items-center gap-3">
            <span className="relative h-12 w-12 shrink-0 overflow-hidden bg-sand">
              <ProductImage src={items[0].image} alt={items[0].name} sizes="48px" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{items[0].name}{items.length > 1 ? ` + ${items.length - 1} more` : ""}</span>
              <span className="block text-xs text-ink/55">{items.reduce((n, i) => n + i.quantity, 0)} item{items.reduce((n, i) => n + i.quantity, 0) > 1 ? "s" : ""} · {shipping === 0 ? "Free delivery" : `Delivery ${formatPrice(shipping)}`} · {isBank ? "Bank transfer" : "Cash on delivery"}</span>
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block text-lg font-bold text-accent-700">{formatPrice(total)}</span>
            {total < subtotal && <span className="block text-xs text-ink/40 line-through">{formatPrice(subtotal)}</span>}
          </span>
        </summary>
        <div className="space-y-1.5 border-t border-ink/10 px-4 py-3 text-sm">
          {items.map((i) => (
            <p key={i.product_id} className="flex justify-between gap-3"><span className="min-w-0 truncate text-ink/70">{i.quantity}× {i.name}</span><span className="shrink-0">{formatPrice(i.price * i.quantity)}</span></p>
          ))}
          {combo > 0 && <p className="flex justify-between text-leaf-600"><span>Combo deal saving</span><span>−{formatPrice(combo)}</span></p>}
          {bundle > 0 && <p className="flex justify-between text-leaf-600"><span>Buy 2 &amp; save</span><span>−{formatPrice(bundle)}</span></p>}
          {isBank && <p className="flex justify-between text-leaf-600"><span>Bank transfer ({BANK.discountPct}%)</span><span>−{formatPrice(bankDiscount(subtotal))}</span></p>}
          {offerDiscount > 0 && <p className="flex justify-between text-accent-700"><span>Special offer · {mmss(msLeft)} left</span><span>−{formatPrice(offerDiscount)}</span></p>}
          <p className="flex justify-between"><span className="text-ink/60">Delivery</span><span className="font-medium text-leaf-600">Free</span></p>
          <p className="flex justify-between border-t border-ink/10 pt-2 font-bold"><span>Total {isBank ? "(bank transfer)" : "(pay on delivery)"}</span><span>{formatPrice(total)}</span></p>
        </div>
      </details>

      <form
        ref={formRef}
        onSubmit={onSubmit}
        onChange={onFormChange}
        onBlur={onFormChange}
        onInvalidCapture={(e) => {
          // A wrong value in a folded optional field (email / postal code) would block silently — open it
          const d = (e.target as HTMLElement).closest("details");
          if (d) d.open = true;
          sendVisitEvent("checkout_error", { label: `invalid field: ${(e.target as HTMLInputElement).name}` });
        }}
        className="mt-5 grid grid-cols-1 gap-6 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-8">
        <div className="min-w-0 space-y-5 lg:space-y-6">
          <section className="card p-5 sm:p-6">
            <h2 className="font-serif text-2xl font-medium">Delivery details</h2>
            <p className="mt-1 text-xs text-ink/55">Only 4 details — no account, no advance payment.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Full name" name="customer_name" required autoComplete="name" className="sm:col-span-2" />
              <div>
                <Field label="Phone number" name="phone" type="tel" required placeholder="03XX XXXXXXX" autoComplete="tel" inputMode="tel" pattern={PK_MOBILE_PATTERN} title="Enter a complete mobile number, e.g. 0300 1234567" />
                <p className="mt-1 text-xs text-ink/50">We’ll call or WhatsApp this number about your order.</p>
              </div>
              <div>
                <label className="label" htmlFor="city">City *</label>
                <input id="city" name="city" list="cities" required className="input" autoComplete="address-level2" placeholder="Start typing your city" />
                <datalist id="cities">{cities.map((c) => <option key={c} value={c} />)}</datalist>
              </div>
              <div className="sm:col-span-2">
                <Suspense fallback={null}><ShareLocation onFix={() => { if (formRef.current) saveLead(formRef.current, items, subtotal); }} /></Suspense>
                <Field label="Complete address" name="address" required placeholder="House #, street, area / block, landmark" autoComplete="street-address"
                  onBlur={(e) => { const v = e.target.value; if (v.trim()) looksThin(v).then(setAddrHint); else setAddrHint(false); }} />
                {addrHint && (
                  <p className="mt-1 text-xs text-amber-700" role="status">{ADDRESS_HINT}{addrNudged ? " — phir bhi order karna hai to dobara “Place order” dabayein." : ""}</p>
                )}
              </div>
            </div>
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer font-medium text-brand-700">+ Add email, postal code or a note (optional)</summary>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <Field label="Email" name="email" type="email" autoComplete="email" placeholder="For order updates & tracking link" />
                <div>
                  <label className="label" htmlFor="postal_code">Postal code</label>
                  <input id="postal_code" name="postal_code" className="input" inputMode="numeric" autoComplete="postal-code" pattern="[0-9]{5}" maxLength={5} placeholder="e.g. 54000" title="5-digit postal code" />
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="notes">Order note</label>
                  <textarea id="notes" name="notes" rows={2} className="input" placeholder="Landmark, preferred delivery time…" />
                </div>
              </div>
            </details>
          </section>
          <section className="card p-5 sm:p-6">
            <h2 className="font-serif text-2xl font-medium">Payment</h2>
            <div className="mt-4 space-y-3">
              <PayOption checked={!isBank} onSelect={() => setPayment("cod")} icon={<Banknote className="h-5 w-5 text-brand-600" />} title="Cash on Delivery" text="Open the parcel and check it, then pay the rider in cash." />
              <PayOption
                checked={isBank}
                onSelect={() => setPayment("bank_transfer")}
                icon={<Landmark className="h-5 w-5 text-brand-600" />}
                title="Bank Transfer"
                badge={`${BANK.discountPct}% OFF`}
                text={`Pay in advance to our ${BANK.bank} account and save ${BANK.discountPct}% on your products.`}
              />
            </div>
            {isBank && (
              <div className="mt-5">
                <BankDetails amount={total} />
                <p className="mt-3 text-xs text-ink/55">Place your order first — you’ll see your order number and these details again on the next page.</p>
              </div>
            )}
          </section>

          <div className="space-y-1.5 px-1 text-xs text-ink/60 lg:hidden">
            <p>✓ We call to confirm before dispatch · delivered in 2–5 working days</p>
            <p>✓ Damaged or faulty? Replacement or refund within 7 days</p>
            {STORE.whatsapp && (
              <a href={`https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent("Assalam o Alaikum, I need help placing an order.")}`} target="_blank" rel="noopener noreferrer" className="block pt-1 font-medium text-[#128C7E]">
                Need help? Order on WhatsApp →
              </a>
            )}
            <p className="pt-1">
              By placing your order you agree to our <Link href="/policies" className="underline">shipping & return policy</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.
            </p>
          </div>
        </div>

        {/* Mobile: always-visible Place order button */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/10 bg-paper/95 px-3 pb-3 pt-2 backdrop-blur lg:hidden">
          {error && <p className="mb-2 bg-rose-50 p-2 text-xs text-rose-700" role="alert">{error}</p>}
          <button type="submit" disabled={submitting} className="flex h-14 w-full items-center justify-center gap-2 bg-accent-600 text-white shadow-lift active:bg-accent-700 disabled:opacity-70">
            {submitting ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Lock className="h-4 w-4" />}
            <span className="text-[15px] font-bold uppercase tracking-[.1em]">{submitting ? "Placing order…" : `Place order · ${formatPrice(total)}`}</span>
          </button>
          <p className="mt-1 text-center text-[11px] text-ink/55">{isBank ? "Bank transfer details shown after ordering" : "Pay cash on delivery · open & check the parcel first"}</p>
        </div>

        <aside className="card hidden h-fit min-w-0 p-5 sm:p-6 lg:sticky lg:top-28 lg:block">
          <h2 className="font-serif text-2xl font-medium">Your order</h2>
          <ul className="mt-4 max-h-72 space-y-4 overflow-y-auto">
            {items.map((i) => (
              <li key={i.product_id} className="flex items-center gap-3">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden bg-sand">
                  <ProductImage src={i.image} alt={i.name} sizes="56px" />
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-gray-800 px-1 text-[11px] font-bold text-white">{i.quantity}</span>
                </div>
                <p className="line-clamp-2 min-w-0 flex-1 break-words text-sm font-medium">{i.name}</p>
                <p className="shrink-0 whitespace-nowrap text-sm font-semibold">{formatPrice(i.price * i.quantity)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-5 space-y-3 border-t pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-ink/65">Subtotal</dt><dd>{formatPrice(subtotal)}</dd></div>
            {combo > 0 && <div className="flex justify-between text-leaf-600"><dt>Combo deal saving</dt><dd>−{formatPrice(combo)}</dd></div>}
            {bundle > 0 && <div className="flex justify-between text-leaf-600"><dt>Buy 2 &amp; save</dt><dd>−{formatPrice(bundle)}</dd></div>}
            {isBank && <div className="flex justify-between text-leaf-600"><dt>Bank transfer discount ({BANK.discountPct}%)</dt><dd>−{formatPrice(bankDiscount(subtotal))}</dd></div>}
            {offerDiscount > 0 && (
              <div className="flex justify-between text-accent-700">
                <dt>Special offer ({offerPct(offer)}%) · <span className="tabular-nums">{mmss(msLeft)}</span> left</dt>
                <dd>−{formatPrice(offerDiscount)}</dd>
              </div>
            )}
            <div className="flex justify-between"><dt className="text-ink/65">Delivery</dt><dd>{shipping === 0 ? "Free" : formatPrice(shipping)}</dd></div>
            <div className="flex justify-between border-t pt-3 text-base font-bold"><dt>{isBank ? "Total (bank transfer)" : "Total (COD)"}</dt><dd>{formatPrice(total)}</dd></div>
          </dl>
          {error && <p className="mt-4 bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
          <button type="submit" disabled={submitting} className="btn-accent mt-5 w-full whitespace-nowrap py-4 text-[15px] tracking-[.08em]">
            {submitting ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Lock className="h-4 w-4" />}
            {submitting ? "Placing order…" : `Place order · ${formatPrice(total)}`}
          </button>
          <ul className="mt-4 space-y-1.5 text-xs text-ink/60">
            <li>✓ {isBank ? "Pay by bank transfer — details shown after you place the order" : "No advance payment — open & check the parcel, then pay cash"}</li>
            <li>✓ We call to confirm before dispatch · delivered in 2–5 working days</li>
            <li>✓ Damaged or faulty? Replacement or refund within 7 days</li>
          </ul>
          {STORE.whatsapp && (
            <a href={`https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent("Assalam o Alaikum, I need help placing an order.")}`} target="_blank" rel="noopener noreferrer" className="mt-3 block text-center text-xs font-medium text-[#128C7E] hover:underline">
              Need help? Order on WhatsApp
            </a>
          )}
          <p className="mt-3 text-center text-xs text-ink/55">
            By placing your order you agree to our <Link href="/policies" className="underline">shipping & return policy</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.
          </p>
        </aside>
      </form>
    </div>
  );
}

function PayOption({ checked, onSelect, icon, title, text, badge }: { checked: boolean; onSelect: () => void; icon: React.ReactNode; title: string; text: string; badge?: string }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 border-2 p-4 transition ${checked ? "border-brand-500 bg-brand-50/50" : "border-ink/10 hover:border-ink/30"}`}>
      <input type="radio" name="payment" checked={checked} onChange={onSelect} className="mt-1 accent-brand-600" />
      <span className="flex-1">
        <span className="flex flex-wrap items-center gap-2 font-semibold">
          {icon} {title}
          {badge && <span className="bg-accent-600 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white">{badge}</span>}
        </span>
        <span className="mt-0.5 block text-sm text-ink/65">{text}</span>
      </span>
    </label>
  );
}

function Field({ label, name, required, className = "", ...rest }: { label: string; name: string; required?: boolean; className?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={className}>
      <label className="label" htmlFor={name}>{label}{required && " *"}</label>
      <input id={name} name={name} required={required} className="input" {...rest} />
    </div>
  );
}
