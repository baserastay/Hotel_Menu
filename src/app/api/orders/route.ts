import { NextResponse, after } from "next/server";
import { z } from "zod";
import { createAdminClient, createPublicClient } from "@/lib/supabase/server";
import { sendOrderAlert } from "@/lib/notify";
import { inr } from "@/lib/utils";
import type { GuestOrder } from "@/lib/types";

const body = z.object({
  slug: z.string().min(1).max(80),
  client_ref: z.string().uuid(),
  room: z.string().max(20),
  name: z.string().max(80),
  phone: z.string().max(20).optional().nullable(),
  note: z.string().max(300).optional().nullable(),
  items: z.array(z.object({ id: z.string().uuid(), qty: z.number().int() })).max(30),
});

/** Guest places an order. All checks (prices, availability, limits) happen inside place_order(). */
export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid order. Please refresh the menu and try again." }, { status: 400 });
  const d = parsed.data;
  const sb = createPublicClient();
  const { data, error } = await sb.rpc("place_order", {
    p_slug: d.slug, p_client_ref: d.client_ref, p_room: d.room, p_name: d.name, p_phone: d.phone ?? null, p_note: d.note ?? null, p_items: d.items,
  });
  if (error) {
    const m = /^(ORDER(_UNAVAILABLE)?): ([\s\S]*)$/.exec(error.message);
    if (!m) console.error("place_order failed", error);
    return NextResponse.json({ error: m ? m[3] : "Could not place the order. Please try again or call reception.", unavailable: m?.[2] === "_UNAVAILABLE" }, { status: m ? 422 : 500 });
  }
  const row = (Array.isArray(data) ? data[0] : data) as { order_no: number; guest_token: string };

  // WhatsApp / SMS alert after the response is sent
  after(async () => {
    if (!process.env.TWILIO_ACCOUNT_SID) return;
    const { data: o } = await sb.rpc("guest_order", { p_token: row.guest_token });
    const order = o as GuestOrder | null;
    if (!order) return;
    const admin = createAdminClient();
    const { data: prop } = await admin.from("properties").select("id").eq("slug", order.property.slug).single();
    const { data: priv } = await admin.from("property_private").select("order_alert_phone").eq("property_id", prop!.id).maybeSingle();
    const lines = order.items.map((i) => `${i.qty} x ${i.name}`).join("\n");
    await sendOrderAlert(priv?.order_alert_phone,
      `New order #${order.order_no} · Room ${order.room_number} · ${order.guest_name}\n${lines}\nTotal ${inr(order.total)}${order.note ? `\nNote: ${order.note}` : ""}`);
  });

  return NextResponse.json({ token: row.guest_token, order_no: row.order_no });
}
