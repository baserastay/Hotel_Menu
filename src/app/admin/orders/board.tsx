"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Phone, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { Badge, VegMark } from "@/components/ui/badge";
import { Modal } from "@/components/ui/dialog";
import { useAction } from "@/components/ui/use-action";
import { saveOrderSettings, setOrderStatus, setOrdersPaid } from "@/app/admin/_actions/orders";
import { cn, fmtDateTime, inr } from "@/lib/utils";
import { OPEN_ORDER_STATUSES, type Order, type OrderStatus } from "@/lib/types";

const TONE: Record<OrderStatus, "gold" | "blue" | "green" | "red" | "neutral"> = {
  placed: "gold", accepted: "blue", preparing: "blue", delivered: "green", rejected: "red", cancelled: "neutral",
};
const LABEL: Record<OrderStatus, string> = {
  placed: "New", accepted: "Accepted", preparing: "Preparing", delivered: "Delivered", rejected: "Rejected", cancelled: "Cancelled by guest",
};
const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string }[]>> = {
  placed: [{ to: "accepted", label: "Accept" }],
  accepted: [{ to: "preparing", label: "Start preparing" }, { to: "delivered", label: "Delivered" }],
  preparing: [{ to: "delivered", label: "Mark delivered" }],
};
type Tab = "new" | "active" | "done";
type Settings = { enabled: boolean; message: string; alertPhone: string; gstPercent: number; gstin: string };

export function OrdersBoard({ pid, orders, canSettings, settings }: {
  pid: string; orders: Order[]; canSettings: boolean; settings: Settings;
}) {
  const router = useRouter();
  const { run, pending } = useAction();
  const [tab, setTab] = useState<Tab>("new");
  const [rejecting, setRejecting] = useState<Order | null>(null);
  const [reason, setReason] = useState("");
  const [cfgOpen, setCfgOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(t); }, []);  // "x min ago"

  const groups = useMemo(() => ({
    new: orders.filter((o) => o.status === "placed"),
    active: orders.filter((o) => o.status === "accepted" || o.status === "preparing"),
    done: orders.filter((o) => !OPEN_ORDER_STATUSES.includes(o.status)),
  }), [orders]);
  const shown = tab === "new" ? [...groups.new].reverse() : groups[tab];  // oldest new order first

  async function move(o: Order, to: OrderStatus, why?: string) {
    setBusy(o.id);
    const r = await run(() => setOrderStatus(pid, o.id, to, why));
    setBusy(null);
    if (!r.ok) router.refresh();  // someone else already changed it
    return r;
  }

  return (
    <>
      {!settings.enabled && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Guest ordering is <b>paused</b>. Guests can see the menu but cannot order.{canSettings && " Turn it back on in Order settings."}
        </p>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(["new", "active", "done"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={cn("rounded-full border px-4 py-2 text-sm font-medium", tab === t ? "border-charcoal bg-charcoal text-white" : "border-line bg-white hover:border-gold")}>
            {t === "new" ? "New" : t === "active" ? "In progress" : "Completed (48 h)"}
            <span className={cn("ml-2 rounded-full px-1.5 text-xs", t === "new" && groups.new.length ? "bg-red-600 text-white" : "bg-sand text-charcoal")}>{groups[t].length}</span>
          </button>
        ))}
        {canSettings && <Button variant="outline" className="ml-auto" onClick={() => setCfgOpen(true)}><Settings2 className="h-4 w-4" /> Order settings</Button>}
      </div>

      {!shown.length ? (
        <Card><EmptyState title={tab === "new" ? "No new orders" : tab === "active" ? "Nothing in progress" : "No completed orders in the last 48 hours"} description={tab === "new" ? "New orders appear here instantly with a sound." : undefined} /></Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((o) => (
            <Card key={o.id} className={cn("flex flex-col p-4", o.status === "placed" && "border-gold ring-1 ring-gold/40")}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-lg font-semibold">Room {o.room_number}</p>
                  <p className="text-sm text-muted">#{o.order_no} · {o.guest_name} · {ago(o.created_at)}</p>
                </div>
                <Badge tone={TONE[o.status]}>{LABEL[o.status]}</Badge>
              </div>
              <ul className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
                {o.order_items.map((i, n) => (
                  <li key={n} className="flex items-center gap-2"><VegMark veg={i.is_veg} /><span className="font-semibold">{i.qty}×</span><span className="flex-1">{i.name}</span><span className="tabular-nums text-muted">{inr(i.line_total)}</span></li>
                ))}
              </ul>
              {o.note && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Note: {o.note}</p>}
              {o.status === "rejected" && o.reject_reason && <p className="mt-2 text-sm text-red-700">Reason: {o.reject_reason}</p>}
              <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-sm">
                <span className="font-semibold">Total {inr(o.total)}{Number(o.gst_amount) > 0 && <span className="ml-1 text-xs font-normal text-muted">(incl. GST {inr(o.gst_amount)})</span>}</span>
                {o.guest_phone && <a href={`tel:${o.guest_phone}`} className="flex items-center gap-1 text-gold-dark"><Phone className="h-3.5 w-3.5" />{o.guest_phone}</a>}
              </div>
              {NEXT[o.status] && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {NEXT[o.status]!.map((n) => (
                    <Button key={n.to} size="sm" variant={n.to === "delivered" ? "success" : "primary"} loading={busy === o.id && pending} onClick={() => move(o, n.to)}>{n.label}</Button>
                  ))}
                  <Button size="sm" variant="outline" onClick={() => { setRejecting(o); setReason(""); }}>Reject</Button>
                </div>
              )}
              {o.status !== "rejected" && o.status !== "cancelled" && (
                <div className="mt-2 flex items-center justify-between rounded-lg bg-sand/50 px-3 py-1.5 text-sm">
                  <Badge tone={o.is_paid ? "green" : "red"}>{o.is_paid ? "Paid" : "Unpaid"}</Badge>
                  <button className="text-xs font-medium text-gold-dark underline" onClick={() => run(() => setOrdersPaid(pid, [o.id], !o.is_paid))}>Mark {o.is_paid ? "unpaid" : "paid"}</button>
                </div>
              )}
              <p className="mt-2 text-[11px] text-muted">Placed {fmtDateTime(o.created_at)}{o.updated_at !== o.created_at ? ` · updated ${fmtDateTime(o.updated_at)}` : ""}</p>
            </Card>
          ))}
        </div>
      )}

      <Modal open={!!rejecting} onClose={() => setRejecting(null)} title={`Reject order #${rejecting?.order_no ?? ""}`}>
        <div className="space-y-4">
          <Field label="Reason (shown to the guest)">
            <Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="Kitchen closed / item finished…" autoFocus />
          </Field>
          <div className="flex flex-wrap gap-2">
            {["Kitchen is closed", "Item just ran out", "Please call reception"].map((r) => (
              <button key={r} type="button" onClick={() => setReason(r)} className="rounded-full border border-line px-3 py-1 text-xs hover:border-gold">{r}</button>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejecting(null)}>Back</Button>
            <Button variant="danger" disabled={!reason.trim()} loading={pending} onClick={async () => { const r = await move(rejecting!, "rejected", reason.trim()); if (r.ok) setRejecting(null); }}>Reject order</Button>
          </div>
        </div>
      </Modal>

      {canSettings && (
        <Modal open={cfgOpen} onClose={() => setCfgOpen(false)} title="Order settings">
          <SettingsForm pid={pid} initial={settings} onDone={() => setCfgOpen(false)} />
        </Modal>
      )}
    </>
  );
}

function SettingsForm({ pid, initial, onDone }: { pid: string; initial: Settings; onDone: () => void }) {
  const { run, pending } = useAction();
  const [v, setV] = useState(initial);
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const r = await run(() => saveOrderSettings(pid, v)); if (r.ok) onDone(); }}>
      <Checkbox label="Guests can order from the QR menu" checked={v.enabled} onChange={(e) => setV({ ...v, enabled: e.target.checked })} />
      {!v.enabled && (
        <Field label="Message shown to guests while paused">
          <Input value={v.message} maxLength={200} onChange={(e) => setV({ ...v, message: e.target.value })} placeholder="Kitchen is closed till 7 PM. Please call reception." />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="GST %" hint="Added on top of menu prices. 0 = no GST."><Input type="number" min={0} max={28} step="0.01" value={v.gstPercent} onChange={(e) => setV({ ...v, gstPercent: Number(e.target.value) })} /></Field>
        <Field label="GSTIN (optional)"><Input value={v.gstin} maxLength={15} onChange={(e) => setV({ ...v, gstin: e.target.value.toUpperCase() })} /></Field>
      </div>
      <Field label="WhatsApp / SMS alert number" hint="With country code, like +919876543210. Alerts are sent only when Twilio is set up in the server settings.">
        <Input value={v.alertPhone} type="tel" onChange={(e) => setV({ ...v, alertPhone: e.target.value })} placeholder="+919876543210" />
      </Field>
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onDone}>Cancel</Button><Button loading={pending}>Save</Button></div>
    </form>
  );
}

function ago(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} d ago`;
}
