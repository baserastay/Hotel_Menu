"use client";
import { useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, StatCard } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { ConfirmButton } from "@/components/ui/dialog";
import { useAction } from "@/components/ui/use-action";
import { setOrdersPaid } from "@/app/admin/_actions/orders";
import { cn, fmtDate, inr } from "@/lib/utils";
import type { Order, OrderStatus } from "@/lib/types";

type Filters = { from: string; to: string; room: string; status: string; paid: string };
type Summary = {
  orders: number; subtotal: number; gst: number; total: number; paid: number; unpaid: number; rejected: number; cancelled: number;
  days: [string, { orders: number; total: number; paid: number; unpaid: number }][];
  rooms: [string, { orders: number; total: number; unpaid: number; unpaidIds: string[]; last: string }][];
  topItems: [string, { qty: number; revenue: number }][];
};
const STATUS: Record<OrderStatus, string> = { placed: "New", accepted: "Accepted", preparing: "Preparing", delivered: "Delivered", rejected: "Rejected", cancelled: "Cancelled" };
const PAGE = 100;

export function RecordsView({ pid, tz, filters, orders, rooms, summary, capped }: {
  pid: string; tz: string; filters: Filters; orders: Order[]; rooms: string[]; summary: Summary; capped: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const { run } = useAction();
  const [f, setF] = useState(filters);
  const [shown, setShown] = useState(PAGE);
  const qs = (x: Filters) => new URLSearchParams(Object.entries(x).filter(([, v]) => v && v !== "all")).toString();
  const apply = (x: Filters) => { setShown(PAGE); router.push(`${path}?${qs(x)}`); };
  const time = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: tz, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  const month = (offset: number) => {
    const [y, m] = filters.to.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1 + offset, 1));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    apply({ ...f, from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) });
  };

  return (
    <>
      <Card className="mb-4 p-4">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); apply(f); }}>
          <Field label="From"><Input type="date" className="w-auto" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
          <Field label="To"><Input type="date" className="w-auto" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
          <Field label="Room">
            <RoomPicker rooms={rooms} value={f.room} onChange={(room) => setF({ ...f, room })} onPick={(room) => { const x = { ...f, room }; setF(x); apply(x); }} />
          </Field>
          <Field label="Status">
            <Select className="w-auto" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
              <option value="all">All</option><option value="delivered">Delivered</option><option value="open">In progress</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option>
            </Select>
          </Field>
          <Field label="Payment">
            <Select className="w-auto" value={f.paid} onChange={(e) => setF({ ...f, paid: e.target.value })}>
              <option value="all">All</option><option value="paid">Paid</option><option value="unpaid">Unpaid</option>
            </Select>
          </Field>
          <Button>Apply</Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => month(-1)}>← Previous month</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => month(1)}>Next month →</Button>
          </div>
          <a href={`/api/orders/export?${qs(filters)}`} className="ml-auto inline-flex h-10 items-center gap-2 rounded-lg bg-gold px-4 text-sm font-medium text-white hover:bg-gold-dark">
            <Download className="h-4 w-4" /> Download Excel (CSV)
          </a>
        </form>
        <p className="mt-2 text-xs text-muted">Showing {fmtDate(filters.from)} to {fmtDate(filters.to)}. Amounts count every order except rejected and cancelled ones.</p>
        {capped && <p className="mt-1 text-xs text-red-700">Only the latest 5,000 orders are shown. Pick a shorter date range for exact totals.</p>}
      </Card>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Orders" value={summary.orders} hint={`${summary.rejected} rejected · ${summary.cancelled} cancelled`} />
        <StatCard label="Total sales" value={inr(summary.total)} hint={summary.gst ? `Incl. GST ${inr(summary.gst)}` : undefined} tone="gold" />
        <StatCard label="Without GST" value={inr(summary.subtotal)} />
        <StatCard label="Paid" value={inr(summary.paid)} tone="green" />
        <StatCard label="Unpaid" value={inr(summary.unpaid)} tone="red" />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader title="Room-wise" description="Use at checkout: what each room ordered and what is still unpaid." />
          {!summary.rooms.length ? <EmptyState title="No orders" /> : (
            <Table head={["Room", "Orders", "Total", "Unpaid", ""]}>
              {summary.rooms.map(([room, r]) => (
                <tr key={room}>
                  <td className="px-4 py-2 font-medium"><button className="underline-offset-2 hover:underline" onClick={() => { const x = { ...f, room }; setF(x); apply(x); }}>Room {room}</button></td>
                  <td className="px-4 py-2 tabular-nums">{r.orders}</td>
                  <td className="px-4 py-2 tabular-nums">{inr(r.total)}</td>
                  <td className={cn("px-4 py-2 tabular-nums", r.unpaid > 0 && "font-semibold text-red-700")}>{inr(r.unpaid)}</td>
                  <td className="px-4 py-2 text-right">
                    {r.unpaidIds.length > 0 && (
                      <ConfirmButton buttonVariant="outline" variant="primary" title={`Mark Room ${room} paid?`}
                        message={`Marks ${r.unpaidIds.length} unpaid order(s) for Room ${room} in this date range as paid (${inr(r.unpaid)}).`}
                        confirmLabel="Mark paid" onConfirm={() => run(() => setOrdersPaid(pid, r.unpaidIds, true))}>Mark paid</ConfirmButton>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card className="overflow-hidden">
          <CardHeader title="Top items" description="Most ordered dishes in this range." />
          {!summary.topItems.length ? <EmptyState title="No orders" /> : (
            <Table head={["Item", "Qty", "Sales"]}>
              {summary.topItems.map(([name, it]) => (
                <tr key={name}><td className="px-4 py-2">{name}</td><td className="px-4 py-2 tabular-nums">{it.qty}</td><td className="px-4 py-2 tabular-nums">{inr(it.revenue)}</td></tr>
              ))}
            </Table>
          )}
        </Card>
      </div>

      <Card className="mb-4 overflow-hidden">
        <CardHeader title="Day-wise" />
        {!summary.days.length ? <EmptyState title="No orders" /> : (
          <Table head={["Date", "Orders", "Sales", "Paid", "Unpaid"]}>
            {summary.days.map(([day, d]) => (
              <tr key={day}>
                <td className="px-4 py-2">{fmtDate(day)}</td><td className="px-4 py-2 tabular-nums">{d.orders}</td>
                <td className="px-4 py-2 tabular-nums">{inr(d.total)}</td><td className="px-4 py-2 tabular-nums text-green-700">{inr(d.paid)}</td>
                <td className="px-4 py-2 tabular-nums text-red-700">{inr(d.unpaid)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title={`All orders (${orders.length})`} />
        {!orders.length ? <EmptyState title="No orders match these filters" /> : (
          <>
            <Table head={["When", "#", "Room", "Guest", "Items", "Total", "Status", "Payment"]}>
              {orders.slice(0, shown).map((o) => {
                const live = o.status !== "rejected" && o.status !== "cancelled";
                return (
                  <tr key={o.id} className={cn(!live && "text-muted")}>
                    <td className="whitespace-nowrap px-4 py-2 text-xs">{time(o.created_at)}</td>
                    <td className="px-4 py-2 tabular-nums">{o.order_no}</td>
                    <td className="px-4 py-2 font-medium">{o.room_number}</td>
                    <td className="px-4 py-2">{o.guest_name}{o.guest_phone && <p className="text-xs text-muted">{o.guest_phone}</p>}</td>
                    <td className="min-w-48 px-4 py-2 text-xs">{o.order_items.map((i) => `${i.qty}× ${i.name}`).join(", ")}{o.note && <p className="text-muted">Note: {o.note}</p>}</td>
                    <td className="whitespace-nowrap px-4 py-2 tabular-nums">{inr(o.total)}{Number(o.gst_amount) > 0 && <p className="text-[11px] text-muted">GST {inr(o.gst_amount)}</p>}</td>
                    <td className="px-4 py-2 text-xs">{STATUS[o.status]}{o.reject_reason && <p className="text-muted">{o.reject_reason}</p>}</td>
                    <td className="px-4 py-2">
                      {live ? (
                        <button onClick={() => run(() => setOrdersPaid(pid, [o.id], !o.is_paid))} title={`Mark ${o.is_paid ? "unpaid" : "paid"}`}>
                          <Badge tone={o.is_paid ? "green" : "red"}>{o.is_paid ? "Paid" : "Unpaid"}</Badge>
                        </button>
                      ) : "—"}
                    </td>
                  </tr>
                );
              })}
            </Table>
            {shown < orders.length && (
              <div className="border-t border-line p-3 text-center"><Button variant="outline" size="sm" onClick={() => setShown(shown + PAGE)}>Show more ({orders.length - shown} left)</Button></div>
            )}
          </>
        )}
      </Card>
    </>
  );
}

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-sand/40 text-left text-xs uppercase tracking-wide text-muted"><tr>{head.map((h, i) => <th key={i} className="px-4 py-2.5">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

/** One box: type a room number, or open the list of the property's rooms. Empty = all rooms. */
function RoomPicker({ rooms, value, onChange, onPick }: { rooms: string[]; value: string; onChange: (v: string) => void; onPick: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const q = value.trim().toLowerCase();
  const list = ["", ...rooms.filter((r) => r.toLowerCase().includes(q))];  // "" = All rooms
  const pick = (r: string) => { setOpen(false); onPick(r); };

  return (
    <div ref={box} className="relative w-36" onBlur={(e) => !box.current?.contains(e.relatedTarget) && setOpen(false)}>
      <Input value={value} maxLength={20} placeholder="All rooms" className="pr-14" role="combobox" aria-expanded={open} aria-label="Room"
        onFocus={() => { setOpen(true); setHi(0); }}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setHi(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, list.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); pick(open && hi > 0 ? list[hi] : value.trim()); }
          else if (e.key === "Escape") setOpen(false);
        }} />
      <div className="absolute right-2 top-2.5 flex items-center gap-0.5 text-muted">
        {value && <button type="button" tabIndex={-1} aria-label="Show all rooms" onClick={() => pick("")}><X className="h-4 w-4" /></button>}
        <button type="button" tabIndex={-1} aria-label="Open room list" onClick={() => setOpen((o) => !o)}><ChevronDown className="h-4 w-4" /></button>
      </div>
      {open && (
        <ul role="listbox" className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-line bg-white py-1 text-sm shadow-lg">
          {list.map((r, i) => (
            <li key={r || "__all"} role="option" aria-selected={i === hi}>
              <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(r)} onMouseEnter={() => setHi(i)}
                className={cn("block w-full px-3 py-1.5 text-left", i === hi && "bg-sand", r === value && "font-semibold")}>
                {r ? `Room ${r}` : "All rooms"}
              </button>
            </li>
          ))}
          {list.length === 1 && q && <li className="px-3 py-1.5 text-xs text-muted">No room in the list. Press Enter to search &ldquo;{value.trim()}&rdquo;.</li>}
        </ul>
      )}
    </div>
  );
}
