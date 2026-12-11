"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { useAction } from "@/components/ui/use-action";
import { addAnnouncement, deleteAnnouncement, toggleAnnouncement, updateSettings } from "@/app/admin/_actions/properties";
import type { PropertySettings } from "@/lib/types";

export function HotelInfoEditor({ pid, settings, announcements }: { pid: string; settings: PropertySettings; announcements: { id: string; message: string; is_active: boolean }[] }) {
  const { run, pending } = useAction();
  const [msg, setMsg] = useState("");
  const { register, handleSubmit } = useForm({
    defaultValues: { ...settings, breakfast_start: settings.breakfast_start.slice(0, 5), breakfast_end: settings.breakfast_end.slice(0, 5) },
  });
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <form onSubmit={handleSubmit((v) => run(() => updateSettings(pid, v)))} className="space-y-4">
        <Field label="Welcome message"><Input {...register("welcome_message")} /></Field>
        <Field label="Reception number"><Input {...register("reception_number")} inputMode="tel" /></Field>
        <Field label="Restaurant timings"><Input {...register("restaurant_timings")} placeholder="12:00 PM – 11:00 PM" /></Field>
        <Field label="Check-in information"><Textarea {...register("checkin_info")} rows={2} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Default breakfast start"><Input type="time" {...register("breakfast_start")} /></Field>
          <Field label="Default breakfast end"><Input type="time" {...register("breakfast_end")} /></Field>
        </div>
        <Button loading={pending}>Save information</Button>
      </form>
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Special announcements</p>
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await run(() => addAnnouncement(pid, msg)); if (r.ok) setMsg(""); }}>
          <Input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="e.g. Live music tonight at 8 PM" maxLength={500} />
          <Button disabled={!msg.trim()}>Add</Button>
        </form>
        <ul className="mt-4 space-y-2">
          {announcements.map((a) => (
            <li key={a.id} className="flex items-start justify-between gap-3 rounded-lg border border-line p-3 text-sm">
              <span className={a.is_active ? "" : "text-muted line-through"}>{a.message}</span>
              <span className="flex shrink-0 items-center gap-2">
                <button onClick={() => run(() => toggleAnnouncement(a.id, !a.is_active))}><Badge tone={a.is_active ? "green" : "neutral"}>{a.is_active ? "Live" : "Hidden"}</Badge></button>
                <button className="text-xs text-red-600 hover:underline" onClick={() => run(() => deleteAnnouncement(a.id))}>Remove</button>
              </span>
            </li>
          ))}
          {!announcements.length && <li className="text-sm text-muted">No announcements.</li>}
        </ul>
      </div>
    </div>
  );
}
