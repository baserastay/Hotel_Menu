"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChefHat, Clock, PackageCheck, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/dialog";
import { VegMark } from "@/components/ui/badge";
import { cn, fmtDateTime, inr } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import type { GuestOrder, OrderStatus } from "@/lib/types";

const STEPS: { key: OrderStatus; label: string; icon: typeof Clock }[] = [
  { key: "placed", label: "Order sent", icon: Clock },
  { key: "accepted", label: "Accepted", icon: CheckCircle2 },
  { key: "preparing", label: "Preparing", icon: ChefHat },
  { key: "delivered", label: "Delivered", icon: PackageCheck },
];

/** Guest order tracker. Re-checks every 10 s while the order is still open. */
export function OrderStatusView({ order, token, slug }: { order: GuestOrder; token: string; slug: string }) {
  const router = useRouter();
  const [cancelling, setCancelling] = useState(false);
  const closed = ["delivered", "rejected", "cancelled"].includes(order.status);
  useEffect(() => {
    if (closed) return;
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), 10_000);
    return () => clearInterval(t);
  }, [closed, router]);

  const step = STEPS.findIndex((s) => s.key === order.status);
  async function cancel() {
    setCancelling(true);
    const { error } = await createClient().rpc("cancel_guest_order", { p_token: token });
    setCancelling(false);
    if (error) toast.error(error.message.replace(/^ORDER: /, "")); else toast.success("Order cancelled");
    router.refresh();
  }

  return (
    <div className="pt-6">
      <div className="rounded-2xl border border-line bg-white p-5">
        <p className="text-xs font-semibold uppercase tracking-widest text-gold">Order #{order.order_no}</p>
        <h1 className="mt-1 font-serif text-2xl">
          {order.status === "rejected" ? "Sorry, we couldn't take this order" : order.status === "cancelled" ? "Order cancelled" : order.status === "delivered" ? "Enjoy your meal!" : "Thank you, your order is in"}
        </h1>
        <p className="mt-1 text-sm text-muted">Room {order.room_number} · {order.guest_name} · {fmtDateTime(order.created_at)}</p>

        {order.status === "rejected" || order.status === "cancelled" ? (
          <p className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {order.status === "rejected" ? `Reason: ${order.reject_reason}` : "This order was cancelled. Nothing will be delivered."}
          </p>
        ) : (
          <ol className="mt-5 grid grid-cols-4 gap-1">
            {STEPS.map((s, n) => (
              <li key={s.key} className="text-center">
                <s.icon className={cn("mx-auto h-6 w-6", n <= step ? "text-green-600" : "text-slate-300")} />
                <div className={cn("mx-auto mt-2 h-1 rounded-full", n <= step ? "bg-green-600" : "bg-slate-200")} />
                <p className={cn("mt-1.5 text-[11px] font-medium", n <= step ? "text-charcoal" : "text-muted")}>{s.label}</p>
              </li>
            ))}
          </ol>
        )}
        {!closed && <p className="mt-4 text-xs text-muted">This page updates by itself. Keep it open to follow your order.</p>}
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-white p-5">
        <ul className="divide-y divide-line">
          {order.items.map((i, n) => (
            <li key={n} className="flex items-center gap-3 py-2 text-sm">
              <VegMark veg={i.is_veg} /><span className="flex-1">{i.qty} × {i.name}</span><span className="tabular-nums">{inr(i.line_total)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 space-y-1 border-t border-line pt-3 text-sm">
          {Number(order.gst_amount) > 0 && <><p className="flex justify-between text-muted"><span>Subtotal</span><span>{inr(order.subtotal)}</span></p>
            <p className="flex justify-between text-muted"><span>GST {Number(order.gst_percent)}%</span><span>{inr(order.gst_amount)}</span></p></>}
          <p className="flex justify-between text-base font-semibold"><span>Total</span><span>{inr(order.total)}</span></p>
        </div>
        {order.note && <p className="mt-2 text-sm text-muted">Note: {order.note}</p>}
        <p className="mt-2 text-xs text-muted">{order.is_paid ? "Paid. Thank you!" : "Pay at delivery or add it to your room bill."}</p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`/menu/${slug}`} className="inline-flex h-10 items-center rounded-lg bg-charcoal px-4 text-sm font-medium text-white">Order more</Link>
        {order.status === "placed" && (
          <ConfirmButton title="Cancel this order?" message="You can cancel until the kitchen accepts the order." confirmLabel="Cancel order" onConfirm={cancel}>
            {cancelling ? "Cancelling…" : "Cancel order"}
          </ConfirmButton>
        )}
        {order.reception && <Button variant="outline" onClick={() => (window.location.href = `tel:${order.reception}`)}>Call reception</Button>}
      </div>
    </div>
  );
}
