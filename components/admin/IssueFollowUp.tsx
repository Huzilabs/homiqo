"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, LoaderCircle, PencilLine } from "lucide-react";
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

export default function IssueFollowUp({ id, status, value, note, compact }: { id: string; status: string; value?: string | null; note?: string | null; compact?: boolean }) {
  const router = useRouter();
  const [cur, setCur] = useState(value || "");
  const [text, setText] = useState(note || "");
  const [saved, setSaved] = useState(note || "");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const meta = ISSUE_FOLLOWUPS.find((f) => f.key === cur);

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
    <span className={`mt-1.5 flex flex-wrap items-center gap-1.5 ${compact ? "" : "text-[12px]"}`}>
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

      {editing ? (
        <form
          className="flex items-center gap-1"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await save({ note: text })) {
              setSaved(text.trim());
              setEditing(false);
            }
          }}
        >
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && (setText(saved), setEditing(false))}
            placeholder="e.g. Will receive tomorrow after 5pm"
            maxLength={200}
            className="h-6 w-56 rounded border border-gray-300 px-1.5 text-[11px] outline-none focus:border-gray-900"
          />
          <button type="submit" disabled={busy} className="flex h-6 w-6 items-center justify-center rounded bg-gray-900 text-white" aria-label="Save note">
            {busy ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className={`inline-flex max-w-[18rem] items-center gap-1 truncate rounded px-1.5 py-0.5 text-[11px] ${saved ? "bg-yellow-50 text-gray-800 ring-1 ring-inset ring-yellow-200" : "text-gray-400 hover:text-gray-800"}`}
          title={saved || "Add a note"}
        >
          <PencilLine className="h-3 w-3 shrink-0" />
          <span className="truncate">{saved || "Add note"}</span>
        </button>
      )}
    </span>
  );
}
