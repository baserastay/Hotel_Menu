"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/form";
import { ConfirmButton } from "@/components/ui/dialog";
import { useAction } from "@/components/ui/use-action";
import { addRooms, deleteRooms, setRoomsActive } from "@/app/admin/_actions/rooms";
import { cn } from "@/lib/utils";

type Room = { id: string; room_number: string; is_active: boolean };

export function RoomsManager({ pid, rooms, editable }: { pid: string; rooms: Room[]; editable: boolean }) {
  const { run, pending } = useAction();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const shown = useMemo(() => rooms.filter((r) => r.room_number.toLowerCase().includes(q.trim().toLowerCase())), [rooms, q]);
  const active = rooms.filter((r) => r.is_active).length;
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const ids = [...picked];
  const done = (r: { ok: boolean }) => { if (r.ok) setPicked(new Set()); };

  return (
    <>
      {!rooms.length ? (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No rooms added yet, so guests can type <b>any</b> room number when they order. Add your rooms below and guests will have to pick one of them.
        </p>
      ) : (
        <p className="mb-4 text-sm text-muted">{active} active room(s) · {rooms.length - active} turned off. Guests can order only for active rooms.</p>
      )}

      {editable && (
        <Card className="mb-4">
          <CardHeader title="Add rooms" description="Type room numbers separated by commas. Use a dash between two numbers for a range." />
          <form className="space-y-3 p-5" onSubmit={async (e) => { e.preventDefault(); const r = await run(() => addRooms(pid, text)); if (r.ok) setText(""); }}>
            <Field label="Rooms" hint="Example: 101-120, 201-220, 301, A-12, Suite 1. Rooms that already exist are skipped.">
              <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="101-120, 201-220" />
            </Field>
            <Button loading={pending} disabled={!text.trim()}>Add rooms</Button>
          </form>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="relative min-w-40 flex-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
            <Input className="pl-9" placeholder="Search rooms" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {editable && shown.length > 0 && (
            <>
              <button type="button" className="text-xs text-gold-dark underline" onClick={() => setPicked(new Set(shown.map((r) => r.id)))}>Select all shown ({shown.length})</button>
              {picked.size > 0 && <button type="button" className="text-xs text-muted underline" onClick={() => setPicked(new Set())}>Clear</button>}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={!picked.size} onClick={() => run(() => setRoomsActive(pid, ids, true)).then(done)}>Turn on</Button>
                <Button size="sm" variant="outline" disabled={!picked.size} onClick={() => run(() => setRoomsActive(pid, ids, false)).then(done)}>Turn off</Button>
                {picked.size > 0 && (
                  <ConfirmButton title={`Delete ${picked.size} room(s)?`} message="Guests will no longer be able to pick these rooms. Past orders keep their room numbers." confirmLabel="Delete" onConfirm={() => run(() => deleteRooms(pid, ids)).then(done)}>Delete</ConfirmButton>
                )}
              </div>
            </>
          )}
        </div>
        {!shown.length ? <EmptyState title={rooms.length ? "No rooms match your search" : "No rooms yet"} /> : (
          <div className="grid grid-cols-3 gap-2 p-4 sm:grid-cols-5 lg:grid-cols-8">
            {shown.map((r) => (
              <label key={r.id} className={cn("flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm",
                picked.has(r.id) ? "border-charcoal bg-sand" : "border-line", !r.is_active && "text-muted line-through")}>
                {editable && <input type="checkbox" className="h-4 w-4 accent-[#b08d57]" checked={picked.has(r.id)} onChange={() => toggle(r.id)} />}
                {r.room_number}
              </label>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
