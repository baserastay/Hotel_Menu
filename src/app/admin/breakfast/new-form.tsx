"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { createBreakfastMenu } from "@/app/admin/_actions/breakfast";

export function NewBreakfastForm({ pid, defaultDate, min, start, end, templates }: { pid: string; defaultDate: string; min: string; start: string; end: string; templates: { id: string; label: string }[] }) {
  const router = useRouter();
  const [v, setV] = useState({ menu_date: defaultDate, title: "Today's Breakfast", start_time: start, end_time: end, copy: "" });
  const [busy, setBusy] = useState(false);
  return (
    <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      const r = await createBreakfastMenu(pid, { menu_date: v.menu_date, title: v.title, start_time: v.start_time, end_time: v.end_time }, v.copy || null);
      setBusy(false);
      if (!r.ok) return toast.error(r.error.includes("unique") || r.error.includes("already exists") ? "A breakfast menu already exists for that date." : r.error);
      toast.success(r.message); router.push(`/admin/breakfast/${r.data!.id}`);
    }}>
      <Field label="Date"><Input type="date" min={min} value={v.menu_date} onChange={(e) => setV({ ...v, menu_date: e.target.value })} required /></Field>
      <Field label="Title" className="lg:col-span-2"><Input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
      <Field label="Start"><Input type="time" value={v.start_time} onChange={(e) => setV({ ...v, start_time: e.target.value })} /></Field>
      <Field label="End"><Input type="time" value={v.end_time} onChange={(e) => setV({ ...v, end_time: e.target.value })} /></Field>
      <Field label="Copy items from">
        <Select value={v.copy} onChange={(e) => setV({ ...v, copy: e.target.value })}>
          <option value="">Start empty</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </Select>
      </Field>
      <div className="sm:col-span-2 lg:col-span-6"><Button loading={busy}>Create draft</Button></div>
    </form>
  );
}
