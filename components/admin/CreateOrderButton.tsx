"use client";
import { useRouter } from "next/navigation";
import { announceConfirmed } from "@/lib/confirm-event";
import { useState } from "react";
import { Plus } from "lucide-react";
import OrderFormModal, { type AdminProduct, type OrderDraft } from "./OrderFormModal";

/** Orders page: "+ Create order" for WhatsApp / phone orders. */
export default function CreateOrderButton({ products }: { products: AdminProduct[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const empty: OrderDraft = { customer_name: "", phone: "", city: "", address: "", notes: "", items: [] };

  async function create(d: OrderDraft, confirm: boolean) {
    const res = await fetch("/api/admin/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customer: d, items: d.items, confirm }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return data.error || "Could not create the order";
    setOpen(false);
    if (confirm && data.booking && !data.booking.ok) alert(`Order ${data.order_number} created, but courier booking failed:\n${data.booking.error}\n\nIt is left Pending — fix the city and press Confirm to book it.`);
    else if (confirm && data.id) announceConfirmed(data.id);
    router.push(`/admin/orders/${data.id}`);
    router.refresh();
    return null;
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-1.5 text-[13px] font-medium text-white shadow-sm hover:bg-black">
        <Plus className="h-4 w-4" /> Create order
      </button>
      {open && <OrderFormModal title="Create order" products={products} initial={empty} onClose={() => setOpen(false)} onCreate={create} />}
    </>
  );
}
