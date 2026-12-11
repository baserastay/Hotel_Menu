"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePropertyRole } from "@/lib/auth";
import { fail, check, type ActionResult } from "@/lib/actions-util";
import { uuid } from "@/lib/schemas";

const ADMIN = ["super_admin", "property_admin"] as const;
const ROOM = /^[A-Za-z0-9/-]([A-Za-z0-9 /-]{0,18}[A-Za-z0-9/-])?$/;
const MAX_BATCH = 500;

/**
 * "101-110, 201-205, A-12, G1" → each room. A range is two plain numbers joined by "-";
 * anything else (like "A-12") is one room number.
 */
function expand(input: string) {
  const out: string[] = [];
  for (const raw of input.split(/[,\n]+/)) {
    const part = raw.trim().replace(/\s+/g, " ");
    if (!part) continue;
    const range = /^(\d{1,6})\s*-\s*(\d{1,6})$/.exec(part);
    if (range) {
      const [a, b] = [Number(range[1]), Number(range[2])];
      if (b < a) throw new Error(`"${part}": the range must go from low to high`);
      if (b - a + 1 > MAX_BATCH) throw new Error(`"${part}" is too many rooms at once (max ${MAX_BATCH})`);
      const width = range[1].length === range[2].length && range[1].startsWith("0") ? range[1].length : 0;  // keep "001-010" padding
      for (let n = a; n <= b; n++) out.push(String(n).padStart(width, "0"));
    } else {
      if (!ROOM.test(part)) throw new Error(`"${part}" is not a valid room number (letters, numbers, - and /, up to 20 characters)`);
      out.push(part);
    }
  }
  return out;
}

export async function addRooms(pid: string, input: string): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), [...ADMIN]);
    const wanted = expand(input);
    if (!wanted.length) throw new Error("Enter at least one room number");
    if (wanted.length > MAX_BATCH) throw new Error(`Add at most ${MAX_BATCH} rooms at once`);
    const sb = await createClient();
    const { data: existing } = check(await sb.from("rooms").select("room_number").eq("property_id", pid));
    const have = new Set((existing ?? []).map((r) => r.room_number.toLowerCase()));
    const fresh = [...new Map(wanted.map((r) => [r.toLowerCase(), r])).values()].filter((r) => !have.has(r.toLowerCase()));
    if (fresh.length) check(await sb.from("rooms").insert(fresh.map((room_number) => ({ property_id: pid, room_number }))));
    revalidatePath("/admin/rooms");
    revalidatePath("/menu", "layout");
    const skipped = wanted.length - fresh.length;
    return { ok: true, message: `${fresh.length} room(s) added${skipped ? `, ${skipped} already existed` : ""}` };
  } catch (e) { return fail(e); }
}

export async function setRoomsActive(pid: string, ids: string[], active: boolean): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), [...ADMIN]);
    const sb = await createClient();
    check(await sb.from("rooms").update({ is_active: active }).eq("property_id", pid).in("id", ids.map((i) => uuid.parse(i))));
    revalidatePath("/admin/rooms");
    revalidatePath("/menu", "layout");
    return { ok: true, message: `${ids.length} room(s) ${active ? "turned on" : "turned off"}` };
  } catch (e) { return fail(e); }
}

/** Past orders keep their room number as text, so deleting a room never touches order records. */
export async function deleteRooms(pid: string, ids: string[]): Promise<ActionResult> {
  try {
    await requirePropertyRole(uuid.parse(pid), [...ADMIN]);
    const sb = await createClient();
    check(await sb.from("rooms").delete().eq("property_id", pid).in("id", ids.map((i) => uuid.parse(i))));
    revalidatePath("/admin/rooms");
    revalidatePath("/menu", "layout");
    return { ok: true, message: `${ids.length} room(s) deleted` };
  } catch (e) { return fail(e); }
}
