"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { CALL_STATUSES, callStatus } from "@/lib/call-status";

/** Small pill to record how the confirmation call went (website only — couriers never see it). "Other" takes a custom text. */
export default function CallStatusSelect({ id, value, note, attempts = 0 }: { id: string; value?: string | null; note?: string | null; attempts?: number }) {
  const router = useRouter();
  const [cur, setCur] = useState(value || "");
  const [text, setText] = useState(note || "");
  const [n, setN] = useState(attempts);
  const [busy, setBusy] = useState(false);
  const c = callStatus(cur);

  async function change(next: string) {
    let custom: string | null = null;
    if (next === "other") {
      const t = window.prompt("Call note", cur === "other" ? text : "");
      if (t === null || !t.trim()) return; // cancelled — keep the old label
      custom = t.trim().slice(0, 200);
    }
    const prev = cur;
    setCur(next);
    setBusy(true);
    const meta = callStatus(next);
    const tries = meta?.attempt ? n + 1 : n;
    const supabase = createClient();
    const { error } = await supabase
      .from("orders")
      .update({ call_status: next || null, call_note: custom, call_attempts: tries, call_status_at: new Date().toISOString() })
      .eq("id", id);
    if (error) {
      setCur(prev);
      setBusy(false);
      alert(`Could not save: ${error.message}`);
      return;
    }
    setN(tries);
    setText(custom || "");
    const { data: o } = await supabase.from("orders").select("status").eq("id", id).maybeSingle();
    await supabase.from("order_events").insert({
      order_id: id,
      status: o?.status || "pending",
      note: custom ? `Call: ${custom}` : meta ? `Call: ${meta.label}${meta.attempt ? ` (attempt ${tries})` : ""}` : "Call label cleared",
    });
    setBusy(false);
    router.refresh();
  }

  return (
    <span className="inline-flex items-center gap-1">
      <select
        value={cur}
        disabled={busy}
        onChange={(e) => change(e.target.value)}
        aria-label="Call status"
        title={cur === "other" ? text : undefined}
        className={`max-w-[11rem] cursor-pointer appearance-none truncate rounded-lg px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset disabled:opacity-60 ${c ? c.style : "bg-transparent text-gray-400 ring-transparent hover:ring-gray-300"}`}
      >
        <option value="">📞 Add call note</option>
        {CALL_STATUSES.map((s) => (
          <option key={s.key} value={s.key}>{s.emoji} {s.key === "other" && cur === "other" && text ? text : s.key === "other" ? "Other (write your own)" : s.label}</option>
        ))}
      </select>
      {cur === "other" && (
        <button type="button" onClick={() => change("other")} disabled={busy} aria-label="Edit call note" className="p-0.5 text-violet-700 hover:text-violet-900">
          <Pencil className="h-3 w-3" />
        </button>
      )}
      {n > 0 && <span className="text-[10px] font-semibold text-orange-700" title="Unanswered call attempts">×{n}</span>}
    </span>
  );
}
