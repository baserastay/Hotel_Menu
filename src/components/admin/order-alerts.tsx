"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

/**
 * Listens for guest orders on every admin page: plays a chime, shows a toast and
 * refreshes the Orders page. RLS limits the events to properties the user can access.
 */
export function OrderAlerts({ propertyId }: { propertyId: string | null }) {
  const router = useRouter();
  const path = usePathname();
  const onOrders = useRef(false);
  onOrders.current = path.startsWith("/admin/orders");
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    // browsers allow sound only after the user has interacted with the page once
    const unlock = () => { audio.current ??= new AudioContext(); audio.current.resume(); };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });

    const chime = () => {
      const ctx = audio.current;
      if (!ctx) return;
      [0, 0.18, 0.36].forEach((t, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = [880, 1175, 1568][i];
        g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.3);
        o.connect(g).connect(ctx.destination);
        o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.32);
      });
    };

    const sb = createClient();
    const filter = propertyId ? { filter: `property_id=eq.${propertyId}` } : {};
    const ch = sb.channel(`orders-${propertyId ?? "all"}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "orders", ...filter }, (p) => {
        const o = p.new as { order_no: number; room_number: string; item_count: number };
        chime();
        toast.success(`New order #${o.order_no} · Room ${o.room_number}`, {
          description: `${o.item_count} item(s)`, duration: 15000,
          action: { label: "Open", onClick: () => router.push("/admin/orders") },
        });
        if (onOrders.current) router.refresh();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders", ...filter }, (p) => {
        const o = p.new as { order_no: number; status: string };
        if (o.status === "cancelled" && (p.old as { status?: string }).status !== "cancelled") toast.info(`Order #${o.order_no} was cancelled by the guest`);
        if (onOrders.current) router.refresh();
      })
      .subscribe();

    // safety net if the realtime connection drops
    const poll = setInterval(() => onOrders.current && document.visibilityState === "visible" && router.refresh(), 30_000);
    return () => {
      sb.removeChannel(ch); clearInterval(poll);
      window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock);
    };
  }, [propertyId, router]);
  return null;
}
