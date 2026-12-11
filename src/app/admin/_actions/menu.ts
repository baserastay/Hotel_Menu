"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePropertyRole } from "@/lib/auth";
import { fail, check, type ActionResult } from "@/lib/actions-util";
import { categorySchema, foodItemSchema, isoDate, uuid, type FoodItemInput } from "@/lib/schemas";

const ADMIN = ["super_admin", "property_admin"] as const;

async function slugOf(sb: Awaited<ReturnType<typeof createClient>>, pid: string) {
  const { data } = await sb.from("properties").select("slug").eq("id", pid).single();
  return data?.slug as string | undefined;
}
async function refreshMenu(sb: Awaited<ReturnType<typeof createClient>>, pid: string) {
  const slug = await slugOf(sb, pid);
  if (slug) revalidatePath(`/menu/${slug}`, "layout");
  revalidatePath("/admin", "layout");
}

// ---------- categories ----------
export async function saveCategory(pid: string, id: string | null, input: unknown): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), [...ADMIN]);
    const data = categorySchema.parse(input);
    const sb = await createClient();
    if (id) check(await sb.from("food_categories").update(data).eq("id", uuid.parse(id)).eq("property_id", pid));
    else check(await sb.from("food_categories").insert({ ...data, property_id: pid }));
    await refreshMenu(sb, pid);
    return { ok: true, message: "Category saved" };
  } catch (e) { return fail(e); }
}

export async function deleteCategory(pid: string, id: string): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), [...ADMIN]);
    const sb = await createClient();
    const { count } = await sb.from("food_items").select("id", { count: "exact", head: true })
      .eq("category_id", uuid.parse(id)).is("deleted_at", null);
    if (count) throw new Error(`Move or delete the ${count} item(s) in this category first.`);
    check(await sb.from("food_categories").update({ deleted_at: new Date().toISOString(), is_active: false }).eq("id", id).eq("property_id", pid));
    await refreshMenu(sb, pid);
    return { ok: true, message: "Category deleted" };
  } catch (e) { return fail(e); }
}

// ---------- food items ----------
export async function saveFoodItem(pid: string, id: string | null, input: FoodItemInput): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), [...ADMIN]);
    const data = foodItemSchema.parse(input);
    const sb = await createClient();
    // composite FK (category_id, property_id) guarantees the category belongs to this property
    if (id) check(await sb.from("food_items").update(data).eq("id", uuid.parse(id)).eq("property_id", pid));
    else check(await sb.from("food_items").insert({ ...data, property_id: pid }));
    await refreshMenu(sb, pid);
    return { ok: true, message: id ? "Item updated" : "Item added" };
  } catch (e) {
    if (e && typeof e === "object" && "message" in e && /foreign key/i.test(String(e.message)))
      return { ok: false, error: "Category does not belong to this property." };
    return fail(e);
  }
}

export async function deleteFoodItem(pid: string, id: string): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), [...ADMIN]);
    const sb = await createClient();
    check(await sb.from("food_items").update({ deleted_at: new Date().toISOString(), is_active: false }).eq("id", uuid.parse(id)).eq("property_id", pid));
    await refreshMenu(sb, pid);
    return { ok: true, message: "Item deleted" };
  } catch (e) { return fail(e); }
}

// ---------- daily availability (reception allowed) ----------
export async function setAvailability(pid: string, itemId: string, date: string, status: "available" | "unavailable" | null): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid));
    isoDate.parse(date);
    const sb = await createClient();
    if (status === null) {
      check(await sb.from("daily_food_availability").delete().eq("food_item_id", uuid.parse(itemId)).eq("avail_date", date).eq("property_id", pid));
    } else {
      check(await sb.from("daily_food_availability").upsert(
        { property_id: pid, food_item_id: uuid.parse(itemId), avail_date: date, status },
        { onConflict: "food_item_id,avail_date" },
      ));
    }
    await refreshMenu(sb, pid);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function bulkAvailability(pid: string, itemIds: string[], date: string, status: "available" | "unavailable" | null): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid));
    isoDate.parse(date);
    const ids = itemIds.map((i) => uuid.parse(i));
    if (!ids.length) return { ok: true };
    const sb = await createClient();
    if (status === null) {
      check(await sb.from("daily_food_availability").delete().eq("property_id", pid).eq("avail_date", date).in("food_item_id", ids));
    } else {
      check(await sb.from("daily_food_availability").upsert(
        ids.map((food_item_id) => ({ property_id: pid, food_item_id, avail_date: date, status })),
        { onConflict: "food_item_id,avail_date" },
      ));
    }
    await refreshMenu(sb, pid);
    return { ok: true, message: `Updated ${ids.length} item(s)` };
  } catch (e) { return fail(e); }
}

/** Sets (or clears) availability for several items over every date from..to (inclusive, max 90 days). */
export async function rangeAvailability(pid: string, itemIds: string[], from: string, to: string, status: "available" | "unavailable" | null): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid));
    isoDate.parse(from); isoDate.parse(to);
    if (to < from) throw new Error("'To' date must be on or after 'From' date.");
    const dates: string[] = [];
    for (let d = new Date(`${from}T00:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) dates.push(d.toISOString().slice(0, 10));
    if (dates.length > 90) throw new Error("Pick a range of 90 days or less.");
    const ids = itemIds.map((i) => uuid.parse(i));
    if (!ids.length) throw new Error("Select at least one item.");
    const sb = await createClient();
    if (status === null) {
      check(await sb.from("daily_food_availability").delete().eq("property_id", pid).gte("avail_date", from).lte("avail_date", to).in("food_item_id", ids));
    } else {
      check(await sb.from("daily_food_availability").upsert(
        dates.flatMap((avail_date) => ids.map((food_item_id) => ({ property_id: pid, food_item_id, avail_date, status }))),
        { onConflict: "food_item_id,avail_date" },
      ));
    }
    await refreshMenu(sb, pid);
    const what = status === "unavailable" ? "blocked" : status === "available" ? "marked available" : "reset";
    return { ok: true, message: `${ids.length} item(s) ${what} for ${dates.length} day(s)` };
  } catch (e) { return fail(e); }
}
