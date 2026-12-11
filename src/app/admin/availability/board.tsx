"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarRange, Search } from "lucide-react";
import { toast } from "sonner";
import { Card, EmptyState } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { VegMark } from "@/components/ui/badge";
import { ConfirmButton } from "@/components/ui/dialog";
import { AvailabilityToggle } from "@/components/ui/availability-toggle";
import { bulkAvailability, rangeAvailability, setAvailability } from "@/app/admin/_actions/menu";
import { cn, fmtDateTime } from "@/lib/utils";
import type { Availability } from "@/lib/types";

type Row = { status: "available" | "unavailable"; at: string; by: string };

export function AvailabilityBoard({ pid, date, today, categories, items, initial }: {
  pid: string; date: string; today: string;
  categories: { id: string; name: string }[];
  items: { id: string; name: string; category_id: string; is_veg: boolean; image_url: string | null }[];
  initial: Record<string, Row>;
}) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [st, setSt] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [from, setFrom] = useState(date < today ? today : date);
  const [to, setTo] = useState(date < today ? today : date);
  const [rangeBusy, setRangeBusy] = useState(false);
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function range(v: "available" | "unavailable" | null) {
    setRangeBusy(true);
    const r = await rangeAvailability(pid, [...picked], from, to, v);
    setRangeBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(r.message);
    if (from <= date && date <= to) setState((s) => {
      const n = { ...s };
      picked.forEach((id) => { if (v) n[id] = { status: v, at: new Date().toISOString(), by: "You" }; else delete n[id]; });
      return n;
    });
    setPicked(new Set());
    router.refresh();
  }

  const status = (id: string): Availability => state[id]?.status ?? null;
  const filtered = useMemo(() => items.filter((i) =>
    (!q || i.name.toLowerCase().includes(q.toLowerCase())) && (!cat || i.category_id === cat) &&
    (!st || (st === "none" ? !state[i.id] : state[i.id]?.status === st))), [items, q, cat, st, state]);

  const counts = { available: 0, unavailable: 0, none: 0 };
  items.forEach((i) => counts[state[i.id]?.status ?? "none"]++);

  async function set(id: string, v: "available" | "unavailable") {
    const prev = state[id];
    setState((s) => ({ ...s, [id]: { status: v, at: new Date().toISOString(), by: "You" } })); // optimistic
    setBusy(id);
    const r = await setAvailability(pid, id, date, v);
    setBusy(null);
    if (!r.ok) { setState((s) => { const n = { ...s }; if (prev) n[id] = prev; else delete n[id]; return n; }); toast.error(r.error); }
  }

  async function bulk(v: "available" | "unavailable" | null) {
    const ids = filtered.map((i) => i.id);
    const r = await bulkAvailability(pid, ids, date, v);
    if (!r.ok) return toast.error(r.error);
    toast.success(r.message);
    setState((s) => {
      const n = { ...s };
      ids.forEach((id) => { if (v) n[id] = { status: v, at: new Date().toISOString(), by: "You" }; else delete n[id]; });
      return n;
    });
    router.refresh();
  }

  const scope = filtered.length === items.length ? "all items" : `${filtered.length} filtered item(s)`;
  return (
    <>
      <div className="mb-4 grid grid-cols-3 gap-3">
        <Stat tone="bg-green-600" label="Available" n={counts.available} onClick={() => setSt(st === "available" ? "" : "available")} active={st === "available"} />
        <Stat tone="bg-red-600" label="Unavailable" n={counts.unavailable} onClick={() => setSt(st === "unavailable" ? "" : "unavailable")} active={st === "unavailable"} />
        <Stat tone="bg-slate-400" label="Not updated" n={counts.none} onClick={() => setSt(st === "none" ? "" : "none")} active={st === "none"} />
      </div>
      <Card className="mb-4 space-y-3 p-4">
        <div className="flex flex-wrap gap-3">
          <Input type="date" className="w-auto" value={date} onChange={(e) => e.target.value && router.push(`/admin/availability?date=${e.target.value}`)} aria-label="Date" />
          {date !== today && <Button variant="outline" onClick={() => router.push("/admin/availability")}>Back to today</Button>}
          <div className="relative min-w-40 flex-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
            <Input className="pl-9" placeholder="Search items" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Select className="w-auto" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select className="w-auto" value={st} onChange={(e) => setSt(e.target.value)}>
            <option value="">Any status</option><option value="available">Available</option><option value="unavailable">Unavailable</option><option value="none">Not updated</option>
          </Select>
        </div>
        <div className="flex flex-wrap gap-2">
          <ConfirmButton buttonVariant="outline" variant="primary" title="Mark all available?" message={`Marks ${scope} as AVAILABLE for this date.`} confirmLabel="Mark available" onConfirm={() => bulk("available")}><span className="text-green-700">● Mark all available</span></ConfirmButton>
          <ConfirmButton buttonVariant="outline" variant="primary" title="Mark all unavailable?" message={`Marks ${scope} as NOT AVAILABLE for this date.`} confirmLabel="Mark unavailable" onConfirm={() => bulk("unavailable")}><span className="text-red-700">● Mark all unavailable</span></ConfirmButton>
          <ConfirmButton title="Reset availability?" message={`Clears the status of ${scope}. They will show 'Availability not updated' to guests.`} confirmLabel="Reset" onConfirm={() => bulk(null)}>Reset</ConfirmButton>
        </div>
      </Card>

      <Card className="mb-4 space-y-3 p-4">
        <p className="flex items-center gap-2 font-medium"><CalendarRange className="h-4 w-4 text-gold" /> Date range</p>
        <p className="text-xs text-muted">Tick items in the list below, choose dates, then block them (or make them available) for every day in the range.</p>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="From"><Input type="date" className="w-auto" value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value); }} /></Field>
          <Field label="To"><Input type="date" className="w-auto" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" loading={rangeBusy} disabled={!picked.size || !from || !to} onClick={() => range("unavailable")}>Block {picked.size || ""} item(s)</Button>
            <Button variant="success" disabled={rangeBusy || !picked.size || !from || !to} onClick={() => range("available")}>Mark available</Button>
            <Button variant="outline" disabled={rangeBusy || !picked.size || !from || !to} onClick={() => range(null)}>Reset</Button>
          </div>
        </div>
        <div className="flex gap-3 text-xs">
          <button type="button" className="text-gold-dark underline" onClick={() => setPicked(new Set(filtered.map((i) => i.id)))}>Select all shown ({filtered.length})</button>
          {picked.size > 0 && <button type="button" className="text-muted underline" onClick={() => setPicked(new Set())}>Clear selection</button>}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {!filtered.length ? <EmptyState title="No items to show" /> : (
          <ul className="divide-y divide-line">
            {filtered.map((i) => {
              const s = status(i.id);
              return (
                <li key={i.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3 transition-colors",
                  s === "available" && "bg-green-50/40", s === "unavailable" && "bg-red-50/40")}>
                  <input type="checkbox" className="h-4 w-4 accent-[#b08d57]" checked={picked.has(i.id)} onChange={() => toggle(i.id)} aria-label={`Select ${i.name}`} />
                  <VegMark veg={i.is_veg} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{i.name}</p>
                    <p className="text-xs text-muted">
                      {categories.find((c) => c.id === i.category_id)?.name}
                      {state[i.id] ? ` · updated ${fmtDateTime(state[i.id].at)} by ${state[i.id].by}` : " · not updated yet"}
                    </p>
                  </div>
                  <AvailabilityToggle value={s} onChange={(v) => set(i.id, v)} disabled={busy === i.id} />
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}

function Stat({ tone, label, n, onClick, active }: { tone: string; label: string; n: number; onClick: () => void; active: boolean }) {
  return (
    <button onClick={onClick} className={cn("rounded-2xl border bg-white p-3 text-left transition sm:p-4", active ? "border-charcoal" : "border-line hover:border-gold")}>
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted"><span className={cn("h-2 w-2 rounded-full", tone)} />{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{n}</p>
    </button>
  );
}
