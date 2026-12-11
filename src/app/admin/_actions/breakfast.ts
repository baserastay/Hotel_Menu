"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePropertyRole } from "@/lib/auth";
import { fail, check, type ActionResult } from "@/lib/actions-util";
import { breakfastItemSchema, breakfastMenuSchema, uuid } from "@/lib/schemas";

const ADMIN = ["super_admin", "property_admin"] as const;

async function refresh(sb: Awaited<ReturnType<typeof createClient>>, pid: string) {
  const { data } = await sb.from("properties").select("slug").eq("id", pid).single();
  if (data?.slug) revalidatePath(`/menu/${data.slug}`, "layout");
  revalidatePath("/admin", "layout");
}

export async function createBreakfastMenu(pid: string, input: unknown, copyFromId?: string | null): Promise<ActionResult<{ id: string }>> {
  try {
    await requirePropertyRole(uuid.parse(pid), [...ADMIN]);
    const data = breakfastMenuSchema.parse(input);
    const sb = await createClient();
    const { data: menu } = check(await sb.from("breakfast_menus").insert({ ...data, property_id: pid, status: "draft" }).select("id").single());
    if (copyFromId) {
      // copy only item definitions (never availability) from a template menu of the SAME property
      const { data: src } = await sb.from("breakfast_menu_items")
        .select("name,description,price,image_url,is_veg,display_order").eq("menu_id", uuid.parse(copyFromId)).eq("property_id", pid);
      if (src?.length) check(await sb.from("breakfast_menu_items").insert(src.map((i) => ({ ...i, menu_id: menu!.id, property_id: pid }))));
    }
    await refresh(sb, pid);
    return { ok: true, data: { id: menu!.id }, message: "Breakfast menu created as draft" };
  } catch (e) { return fail(e); }
}

export async function updateBreakfastMenu(pid: string, id: string, input: unknown): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), [...ADMIN]);
    const data = breakfastMenuSchema.parse(input);
    const sb = await createClient();
    check(await sb.from("breakfast_menus").update(data).eq("id", uuid.parse(id)).eq("property_id", pid));
    await refresh(sb, pid);
    return { ok: true, message: "Breakfast menu saved" };
  } catch (e) { return fail(e); }
}

export async function setBreakfastStatus(pid: string, id: string, status: "draft" | "published"): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), [...ADMIN]);
    const sb = await createClient();
    if (status === "published") {
      const { count } = await sb.from("breakfast_menu_items").select("id", { count: "exact", head: true }).eq("menu_id", uuid.parse(id));
      if (!count) throw new Error("Add at least one item before publishing.");
    }
    check(await sb.from("breakfast_menus").update({ status }).eq("id", uuid.parse(id)).eq("property_id", pid));
    await refresh(sb, pid);
    return { ok: true, message: status === "published" ? "Breakfast published" : "Moved back to draft" };
  } catch (e) { return fail(e); }
}

export async function deleteBreakfastMenu(pid: string, id: string): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), [...ADMIN]);
    const sb = await createClient();
    check(await sb.from("breakfast_menus").delete().eq("id", uuid.parse(id)).eq("property_id", pid));
    await refresh(sb, pid);
    return { ok: true, message: "Breakfast menu deleted" };
  } catch (e) { return fail(e); }
}

export async function saveBreakfastItem(pid: string, menuId: string, id: string | null, input: unknown): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), [...ADMIN]);
    const data = breakfastItemSchema.parse(input);
    const sb = await createClient();
    if (id) check(await sb.from("breakfast_menu_items").update(data).eq("id", uuid.parse(id)).eq("property_id", pid));
    else check(await sb.from("breakfast_menu_items").insert({ ...data, menu_id: uuid.parse(menuId), property_id: pid }));
    await refresh(sb, pid);
    return { ok: true, message: "Breakfast item saved" };
  } catch (e) { return fail(e); }
}

export async function deleteBreakfastItem(pid: string, id: string): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), [...ADMIN]);
    const sb = await createClient();
    check(await sb.from("breakfast_menu_items").delete().eq("id", uuid.parse(id)).eq("property_id", pid));
    await refresh(sb, pid);
    return { ok: true, message: "Item removed" };
  } catch (e) { return fail(e); }
}

/** Reception allowed: DB trigger restricts non-admins to the availability column. */
export async function setBreakfastItemAvailability(pid: string, id: string, availability: "available" | "unavailable" | null): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid));
    const sb = await createClient();
    const { data } = check(await sb.from("breakfast_menu_items").update({ availability }).eq("id", uuid.parse(id)).eq("property_id", pid).select("id"));
    if (!data?.length) throw new Error("Item not found");
    await refresh(sb, pid);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function bulkBreakfastAvailability(pid: string, menuId: string, availability: "available" | "unavailable" | null): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid));
    const sb = await createClient();
    check(await sb.from("breakfast_menu_items").update({ availability }).eq("menu_id", uuid.parse(menuId)).eq("property_id", pid));
    await refresh(sb, pid);
    return { ok: true, message: "Breakfast availability updated" };
  } catch (e) { return fail(e); }
}

