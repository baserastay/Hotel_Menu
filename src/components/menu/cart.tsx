"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { VegMark } from "@/components/ui/badge";
import { cn, inr } from "@/lib/utils";
import type { FoodItem } from "@/lib/types";

export type Ordering = { slug: string; enabled: boolean; message: string | null; gstPercent: number; rooms: string[] };
type Cart = Record<string, number>;
const MAX_QTY = 20;

const read = <T,>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? "") as T; } catch { return fallback; }
};

/** Cart kept per property in localStorage so a page refresh or live menu update does not lose it. */
export function useCart(slug: string, orderable: Map<string, FoodItem>) {
  const key = `cart:${slug}`;
  const [cart, setCart] = useState<Cart>({});
  useEffect(() => setCart(read<Cart>(key, {})), [key]);
  const save = useCallback((next: Cart) => { setCart(next); localStorage.setItem(key, JSON.stringify(next)); }, [key]);

  // drop items that were removed, hidden or marked unavailable while they sat in the cart
  useEffect(() => {
    const gone = Object.keys(cart).filter((id) => !orderable.has(id));
    if (!gone.length) return;
    const next = { ...cart };
    gone.forEach((id) => delete next[id]);
    save(next);
    toast.info(`${gone.length} item(s) in your cart are no longer available and were removed.`);
  }, [cart, orderable, save]);

  const change = (id: string, delta: number) => {
    const qty = Math.min(MAX_QTY, Math.max(0, (cart[id] ?? 0) + delta));
    if ((cart[id] ?? 0) + delta > MAX_QTY) toast.info(`Maximum ${MAX_QTY} per item. Call reception for larger orders.`);
    const next = { ...cart, [id]: qty };
    if (!qty) delete next[id];
    save(next);
  };
  return { cart, change, clear: () => save({}) };
}

export function QtyControl({ qty, onChange, name }: { qty: number; onChange: (d: number) => void; name: string }) {
  if (!qty) {
    return (
      <button type="button" onClick={() => onChange(1)} aria-label={`Add ${name}`}
        className="no-print mt-2 inline-flex h-8 items-center gap-1 rounded-full border border-gold px-3 text-xs font-semibold text-gold-dark hover:bg-gold hover:text-white">
        <Plus className="h-3.5 w-3.5" /> Add
      </button>
    );
  }
  return (
    <div className="no-print mt-2 inline-flex h-8 items-center rounded-full bg-charcoal text-white">
      <button type="button" className="px-2.5" onClick={() => onChange(-1)} aria-label={`Remove one ${name}`}><Minus className="h-3.5 w-3.5" /></button>
      <span className="min-w-5 text-center text-sm font-semibold tabular-nums">{qty}</span>
      <button type="button" className="px-2.5" onClick={() => onChange(1)} aria-label={`Add one ${name}`}><Plus className="h-3.5 w-3.5" /></button>
    </div>
  );
}

type Guest = { room: string; name: string; phone: string };

export function CartBar({ ordering, items, cart, change, clear }: {
  ordering: Ordering; items: Map<string, FoodItem>; cart: Cart; change: (id: string, d: number) => void; clear: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [guest, setGuest] = useState<Guest>({ room: "", name: "", phone: "" });
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [ref, setRef] = useState("");
  const [recent, setRecent] = useState<{ token: string; no: number }[]>([]);
  useEffect(() => {
    setGuest(read<Guest>("guest", { room: "", name: "", phone: "" }));
    setRecent(read(`orders:${ordering.slug}`, []));
  }, [ordering.slug]);

  const lines = useMemo(() => Object.entries(cart).flatMap(([id, qty]) => { const i = items.get(id); return i ? [{ ...i, qty }] : []; }), [cart, items]);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + Number(l.price) * l.qty, 0);
  const gst = Math.round(subtotal * ordering.gstPercent) / 100;
  const total = subtotal + gst;
  // with a room list, the saved room from a past stay must still be on it
  const roomOk = ordering.rooms.length ? ordering.rooms.includes(guest.room) : /^[A-Za-z0-9 /-]{1,20}$/.test(guest.room.trim());
  const valid = roomOk && guest.name.trim().length > 0 &&
    (!guest.phone.trim() || /^\+?[0-9 ]{7,16}$/.test(guest.phone.trim()));

  async function placeOrder() {
    if (sending || !lines.length || !valid) return;
    if (!navigator.onLine) return toast.error("You are offline. Connect to the internet and try again.");
    setSending(true);
    // one id per checkout attempt: retries after a network error can never create a second order
    const client_ref = ref || crypto.randomUUID();
    setRef(client_ref);
    try {
      const res = await fetch("/api/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: ordering.slug, client_ref, room: guest.room.trim(), name: guest.name.trim(), phone: guest.phone.trim() || null, note: note.trim() || null, items: lines.map((l) => ({ id: l.id, qty: l.qty })) }),
      });
      const r = await res.json().catch(() => ({ error: "Could not reach the hotel. Please try again." }));
      if (!res.ok) {
        toast.error(r.error);
        if (r.unavailable) { setRef(""); router.refresh(); }  // menu reloads, unavailable items drop out of the cart
        return;
      }
      localStorage.setItem("guest", JSON.stringify(guest));
      localStorage.setItem(`orders:${ordering.slug}`, JSON.stringify([{ token: r.token, no: r.order_no }, ...recent].slice(0, 10)));
      clear(); setNote(""); setRef(""); setOpen(false);
      router.push(`/menu/${ordering.slug}/order/${r.token}`);
    } catch {
      toast.error("Network problem. Tap Place order again: you will not be charged twice.");
    } finally { setSending(false); }
  }

  return (
    <>
      {recent.length > 0 && (
        <div className="no-print mt-4 flex flex-wrap gap-2 text-xs">
          <span className="text-muted">Your orders:</span>
          {recent.slice(0, 3).map((o) => <a key={o.token} href={`/menu/${ordering.slug}/order/${o.token}`} className="rounded-full border border-line bg-white px-2.5 py-1 font-medium hover:border-gold">#{o.no}</a>)}
        </div>
      )}
      {!ordering.enabled && (
        <p className="no-print mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {ordering.message || "Online ordering is paused right now. Please call reception to order."}
        </p>
      )}
      {ordering.enabled && count > 0 && (
        <div className="no-print fixed inset-x-0 bottom-0 z-40 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button onClick={() => setOpen(true)} className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between rounded-2xl bg-charcoal px-5 text-white shadow-2xl">
            <span className="flex items-center gap-2 text-sm font-medium"><ShoppingBag className="h-5 w-5 text-gold" /> {count} item{count > 1 ? "s" : ""} · {inr(total)}</span>
            <span className="text-sm font-semibold">View cart →</span>
          </button>
        </div>
      )}
      <Modal open={open} onClose={() => !sending && setOpen(false)} title="Your order">
        {!lines.length ? <p className="py-6 text-center text-sm text-muted">Your cart is empty.</p> : (
          <div className="space-y-4">
            <ul className="divide-y divide-line">
              {lines.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-2.5">
                  <VegMark veg={l.is_veg} />
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{l.name}</p><p className="text-xs text-muted">{inr(l.price)} each</p></div>
                  <QtyControl qty={l.qty} onChange={(d) => change(l.id, d)} name={l.name} />
                  <span className="w-16 text-right text-sm font-semibold tabular-nums">{inr(Number(l.price) * l.qty)}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-1 border-t border-line pt-3 text-sm">
              {gst > 0 && <><p className="flex justify-between text-muted"><span>Subtotal</span><span>{inr(subtotal)}</span></p>
                <p className="flex justify-between text-muted"><span>GST {ordering.gstPercent}%</span><span>{inr(gst)}</span></p></>}
              <p className="flex justify-between text-base font-semibold"><span>Total</span><span>{inr(total)}</span></p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Room number *">
                {ordering.rooms.length ? (
                  <Select value={ordering.rooms.includes(guest.room) ? guest.room : ""} onChange={(e) => setGuest({ ...guest, room: e.target.value })}>
                    <option value="" disabled>Select your room</option>
                    {ordering.rooms.map((r) => <option key={r} value={r}>{r}</option>)}
                  </Select>
                ) : (
                  <Input value={guest.room} maxLength={20} inputMode="text" onChange={(e) => setGuest({ ...guest, room: e.target.value })} placeholder="204" />
                )}
              </Field>
              <Field label="Your name *"><Input value={guest.name} maxLength={80} autoComplete="name" onChange={(e) => setGuest({ ...guest, name: e.target.value })} /></Field>
              <Field label="Phone (optional)" className="col-span-2"><Input value={guest.phone} maxLength={20} type="tel" autoComplete="tel" onChange={(e) => setGuest({ ...guest, phone: e.target.value })} placeholder="+91 98765 43210" /></Field>
              <Field label="Note for the kitchen" className="col-span-2"><Textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Less spicy, no onion…" /></Field>
            </div>
            <p className="text-xs text-muted">Pay at delivery or add it to your room bill. Prices are confirmed by the hotel when you order.</p>
            <Button className={cn("h-12 w-full text-base")} loading={sending} disabled={!valid} onClick={placeOrder}>Place order · {inr(total)}</Button>
            {!valid && <p className="text-center text-xs text-muted">{ordering.rooms.length ? "Select your room" : "Enter a valid room number"} and your name to order.</p>}
          </div>
        )}
      </Modal>
    </>
  );
}
