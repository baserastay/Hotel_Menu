"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePropertyRole, requireSuper } from "@/lib/auth";
import { fail, check, type ActionResult } from "@/lib/actions-util";
import { qrSchema, uuid } from "@/lib/schemas";

export async function createQr(input: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const s = await requireSuper();
    const data = qrSchema.parse(input);
    const sb = await createClient();
    const { count } = await sb.from("qr_codes").select("id", { count: "exact", head: true }).eq("property_id", data.property_id);
    if (count) throw new Error("This property already has a QR code. Each property gets only one.");
    const { data: row } = check(await sb.from("qr_codes").insert({ ...data, created_by: s.userId }).select("id").single());
    revalidatePath("/admin/qr");
    return { ok: true, data: { id: row!.id }, message: "QR code generated" };
  } catch (e) { return fail(e); }
}

export async function updateQr(id: string, input: { name: string }): Promise<ActionResult> {
  try {
    await requireSuper();
    const sb = await createClient();
    const { data: cur } = check(await sb.from("qr_codes").select("property_id").eq("id", uuid.parse(id)).single());
    const data = qrSchema.parse({ ...input, property_id: cur!.property_id });
    // property_id is immutable: the QR's destination never changes
    check(await sb.from("qr_codes").update({ name: data.name }).eq("id", id));
    revalidatePath("/admin/qr");
    return { ok: true, message: "QR details updated" };
  } catch (e) { return fail(e); }
}

/** Owner and the property's admins may deactivate / reactivate. */
export async function setQrStatus(id: string, status: "active" | "inactive"): Promise<ActionResult> {
  try {
    const sb = await createClient();
    const { data: cur } = check(await sb.from("qr_codes").select("property_id").eq("id", uuid.parse(id)).single());
    await requirePropertyRole(cur!.property_id, ["super_admin", "property_admin"]);
    check(await sb.rpc("set_qr_status", { p_qr: id, p_status: status }));
    revalidatePath("/admin/qr");
    return { ok: true, message: status === "active" ? "QR reactivated" : "QR deactivated" };
  } catch (e) { return fail(e); }
}

/** Owner only. The property keeps its QR code string, so generating again restores the same QR. */
export async function deleteQr(id: string): Promise<ActionResult> {
  try {
    await requireSuper();
    const sb = await createClient();
    check(await sb.from("qr_codes").delete().eq("id", uuid.parse(id)));
    revalidatePath("/admin/qr");
    return { ok: true, message: "QR deleted. Generate it again any time: it gets the same code, so printed copies keep working." };
  } catch (e) { return fail(e); }
}
