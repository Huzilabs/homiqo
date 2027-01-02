"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/** What you did about a delivery problem (admin only — PostEx never sees it). */
export const ISSUE_FOLLOWUPS = [
  { key: "no_answer", label: "Called — no answer", emoji: "📵", style: "bg-orange-50 text-orange-800 ring-orange-200" },
  { key: "whatsapp", label: "Messaged on WhatsApp", emoji: "💬", style: "bg-sky-50 text-sky-800 ring-sky-200" },
  { key: "will_receive", label: "Talked — will receive", emoji: "✅", style: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  { key: "new_address", label: "Got correct address", emoji: "📍", style: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  { key: "reattempt", label: "Asked the courier to re-attempt", emoji: "🔁", style: "bg-indigo-50 text-indigo-800 ring-indigo-200" },
  { key: "refused", label: "Customer refused / cancel", emoji: "❌", style: "bg-rose-50 text-rose-800 ring-rose-200" },
] as const;

export default function IssueFollowUp({ id, status, value, note, since, compact }: { id: string; status: string; value?: string | null; note?: string | null; since?: string | null; compact?: boolean }) {
  const router = useRouter();
  const [cur, setCur] = useState(value || "");
  const [text, setText] = useState(note || "");
  const [saved, setSaved] = useState(note || "");
  const [busy, setBusy] = useState(false);
  const meta = ISSUE_FOLLOWUPS.find((f) => f.key === cur);
  // how long this delivery problem has been open (issue_since = first failed attempt)
  const days = since ? Math.floor((Date.now() - new Date(since).getTime()) / 86400e3) : null;
  const changed = text.trim() !== saved.trim();

  async function save(next: { followup?: string; note?: string }) {
    setBusy(true);
    const supabase = createClient();
    const patch: Record<string, string | null> = { issue_updated_at: new Date().toISOString() };
    if ("followup" in next) patch.issue_followup = next.followup || null;
    if ("note" in next) patch.issue_note = (next.note || "").trim() || null;
    const { error } = await supabase.from("orders").update(patch).eq("id", id);
    if (error) {
      setBusy(false);
      alert(`Could not save: ${error.message}`);
      return false;
    }
    const f = ISSUE_FOLLOWUPS.find((x) => x.key === next.followup);
    const line = "followup" in next ? `Delivery issue: ${f ? f.label : "follow-up cleared"}` : `Delivery issue note: ${(next.note || "").trim() || "(cleared)"}`;
    await supabase.from("order_events").insert({ order_id: id, status, note: line });
    setBusy(false);
    router.refresh();
    return true;
  }

  return (
    <span className={`mt-1.5 flex flex-col items-start gap-1.5 ${compact ? "" : "text-[12px]"}`}>
      <span className="flex flex-wrap items-center gap-1.5">
        {days !== null && (
          <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${days >= 3 ? "bg-red-900 text-white ring-red-900" : "bg-red-50 text-red-700 ring-red-200"}`}>
            Issue {days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"}`}
          </span>
        )}
        <select
          value={cur}
          disabled={busy}
          onChange={async (e) => {
            const prev = cur;
            setCur(e.target.value);
            if (!(await save({ followup: e.target.value }))) setCur(prev);
          }}
          aria-label="What did you do about this delivery problem?"
          className={`max-w-[13rem] cursor-pointer appearance-none rounded-lg px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset disabled:opacity-60 ${meta ? meta.style : "bg-white text-gray-500 ring-gray-300 hover:ring-gray-400"}`}
        >
          <option value="">☎️ Not followed up yet</option>
          {ISSUE_FOLLOWUPS.map((f) => (
            <option key={f.key} value={f.key}>{f.emoji} {f.label}</option>
          ))}
        </select>
      </span>

      {/* Issue notes: admin only, never printed on the airway bill (that uses orders.notes) */}
      <form
        className="flex w-full max-w-[20rem] items-start gap-1"
        onSubmit={async (e) => {
          e.preventDefault();
          if (changed && (await save({ note: text }))) setSaved(text.trim());
        }}
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setText(saved);
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); }
          }}
          rows={saved || text ? 2 : 1}
          placeholder="Issue notes, e.g. will receive tomorrow after 5pm"
          maxLength={500}
          aria-label="Issue notes"
          className={`min-h-[1.75rem] w-full resize-y rounded-md border px-1.5 py-1 text-[11px] leading-snug outline-none focus:border-gray-900 ${saved ? "border-yellow-300 bg-yellow-50 text-gray-800" : "border-gray-300 bg-white"}`}
        />
        {changed && (
          <button type="submit" disabled={busy} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-gray-900 text-white" aria-label="Save issue note">
            {busy ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
          </button>
        )}
      </form>
    </span>
  );
}
