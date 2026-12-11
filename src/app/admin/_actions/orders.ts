"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePropertyRole } from "@/lib/auth";
import { fail, check, type ActionResult } from "@/lib/actions-util";
import { uuid } from "@/lib/schemas";
import type { OrderStatus } from "@/lib/types";

const clean = (e: unknown) => {
  const r = fail(e);
  return r.ok ? r : { ok: false as const, error: r.error.replace(/^ORDER: /, "") };
};

/** Accept / preparing / delivered / reject. Allowed transitions are enforced in update_order_status(). */
export async function setOrderStatus(pid: string, orderId: string, status: OrderStatus, reason?: string): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid));
    const sb = await createClient();
    check(await sb.rpc("update_order_status", { p_order: uuid.parse(orderId), p_status: status, p_reason: reason ?? null }));
    revalidatePath("/admin/orders");
    return { ok: true };
  } catch (e) { return clean(e); }
}

/** Pause / resume guest ordering and set the WhatsApp/SMS alert number. Admins only. */
export async function setOrdersPaid(pid: string, orderIds: string[], paid: boolean): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid));
    const ids = orderIds.map((i) => uuid.parse(i));
    if (!ids.length) return { ok: true };
    const sb = await createClient();
    check(await sb.rpc("set_orders_paid", { p_orders: ids, p_paid: paid }));
    revalidatePath("/admin/orders");
    revalidatePath("/admin/records");
    return { ok: true, message: `${ids.length} order(s) marked ${paid ? "paid" : "unpaid"}` };
  } catch (e) { return clean(e); }
}

export async function saveOrderSettings(pid: string, input: { enabled: boolean; message: string; alertPhone: string; gstPercent: number; gstin: string }): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), ["super_admin", "property_admin"]);
    const phone = input.alertPhone.replace(/[\s-]/g, "");
    if (phone && !/^\+[0-9]{8,15}$/.test(phone)) throw new Error("Alert number must include the country code, like +919876543210");
    const gst = Number(input.gstPercent);
    if (!Number.isFinite(gst) || gst < 0 || gst > 28) throw new Error("GST must be between 0 and 28%");
    const gstin = input.gstin.trim().toUpperCase();
    if (gstin && !/^[0-9A-Z]{15}$/.test(gstin)) throw new Error("GSTIN must be 15 letters/digits");
    const sb = await createClient();
    check(await sb.from("property_settings").update({ orders_enabled: input.enabled, orders_paused_message: input.message.trim().slice(0, 200) || null, gst_percent: gst, gstin: gstin || null }).eq("property_id", pid));
    check(await sb.from("property_private").upsert({ property_id: pid, order_alert_phone: phone || null }));
    revalidatePath("/admin/orders");
    revalidatePath("/menu", "layout");
    return { ok: true, message: input.enabled ? "Ordering is on" : "Ordering is paused" };
  } catch (e) { return clean(e); }
}
