"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePropertyRole, requireSuper } from "@/lib/auth";
import { fail, check, type ActionResult } from "@/lib/actions-util";
import { propertySchema, settingsSchema, uuid, type PropertyInput } from "@/lib/schemas";

export async function createProperty(input: PropertyInput): Promise<ActionResult<{ id: string }>> {
  try {
    await requireSuper();
    const data = propertySchema.parse(input);
    const sb = await createClient();
    // init_property trigger creates settings + default categories (never copies another property's data)
    const { data: row } = check(await sb.from("properties").insert(data).select("id").single());
    revalidatePath("/admin", "layout");
    return { ok: true, data: { id: row!.id }, message: "Property created" };
  } catch (e) { return fail(e); }
}

export async function updateProperty(id: string, input: PropertyInput): Promise<ActionResult> {
  try {
    await requireSuper();
    const data = propertySchema.parse(input);
    const sb = await createClient();
    check(await sb.from("properties").update({ ...data, archived_at: data.status === "archived" ? new Date().toISOString() : null }).eq("id", uuid.parse(id)));
    revalidatePath("/admin", "layout");
    revalidatePath(`/menu/${data.slug}`);
    return { ok: true, message: "Property saved" };
  } catch (e) { return fail(e); }
}

export async function setPropertyStatus(id: string, status: "active" | "inactive" | "archived"): Promise<ActionResult> {
  try {
    await requireSuper();
    const sb = await createClient();
    check(await sb.from("properties").update({ status, archived_at: status === "archived" ? new Date().toISOString() : null }).eq("id", uuid.parse(id)));
    revalidatePath("/admin", "layout");
    return { ok: true, message: `Property ${status}` };
  } catch (e) { return fail(e); }
}

/** Hard delete — only allowed once archived, to avoid accidents. */
export async function deleteProperty(id: string, confirmSlug: string): Promise<ActionResult> {
  try {
    await requireSuper();
    const sb = await createClient();
    const { data: p } = check(await sb.from("properties").select("slug,status").eq("id", uuid.parse(id)).single());
    if (p!.status !== "archived") throw new Error("Archive the property before deleting it.");
    if (p!.slug !== confirmSlug) throw new Error("Slug confirmation does not match.");
    check(await sb.from("properties").delete().eq("id", id));
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Property permanently deleted" };
  } catch (e) { return fail(e); }
}

export async function updateSettings(pid: string, input: unknown): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), ["super_admin", "property_admin"]);
    const data = settingsSchema.parse(input);
    const sb = await createClient();
    check(await sb.from("property_settings").update(data).eq("property_id", pid));
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Hotel information saved" };
  } catch (e) { return fail(e); }
}

export async function addAnnouncement(pid: string, message: string): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), ["super_admin", "property_admin"]);
    const m = message.trim();
    if (!m || m.length > 500) throw new Error("Announcement must be 1–500 characters");
    const sb = await createClient();
    check(await sb.from("hotel_announcements").insert({ property_id: pid, message: m }));
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Announcement added" };
  } catch (e) { return fail(e); }
}

export async function toggleAnnouncement(id: string, is_active: boolean): Promise<ActionResult> {
  try {
    const sb = await createClient();
    const { data } = check(await sb.from("hotel_announcements").update({ is_active }).eq("id", uuid.parse(id)).select("id"));
    if (!data?.length) throw new Error("Not found or not permitted");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function deleteAnnouncement(id: string): Promise<ActionResult> {
  try {
    const sb = await createClient();
    const { data } = check(await sb.from("hotel_announcements").delete().eq("id", uuid.parse(id)).select("id"));
    if (!data?.length) throw new Error("Not found or not permitted");
    return { ok: true, message: "Announcement removed" };
  } catch (e) { return fail(e); }
}

/** Rename only; allowed for any staff member of the property (owner, admin, reception). */
export async function renameProperty(pid: string, name: string): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid));
    const sb = await createClient();
    check(await sb.rpc("rename_property", { p_property: pid, p_name: name }));
    revalidatePath("/admin", "layout");
    revalidatePath("/menu", "layout");
    return { ok: true, message: "Property name saved" };
  } catch (e) { return fail(e); }
}
