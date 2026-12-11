import "server-only";
import { createClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/utils";

export interface PropStat {
  id: string; name: string; city: string; slug: string; status: string; today: string;
  qrCount: number; items: number; available: number; unavailable: number; notUpdated: number;
  breakfast: "published" | "draft" | "none"; scans7d: number;
}

/** Per-property figures, each computed against that property's own "today" (timezone-aware). */
export async function propertyStats(props: { id: string; name: string; city: string; slug: string; status: string; timezone: string }[]): Promise<PropStat[]> {
  if (!props.length) return [];
  const sb = await createClient();
  const ids = props.map((p) => p.id);
  const todays = [...new Set(props.map((p) => todayIn(p.timezone)))];
  const since = new Date(Date.now() - 7 * 86400000).toISOString();

  const [items, avail, qrs, bm, scans] = await Promise.all([
    sb.from("food_items").select("id, property_id").in("property_id", ids).eq("is_active", true).is("deleted_at", null),
    sb.from("daily_food_availability").select("food_item_id, property_id, avail_date, status").in("property_id", ids).in("avail_date", todays),
    sb.from("qr_codes").select("property_id").in("property_id", ids).eq("status", "active"),
    sb.from("breakfast_menus").select("property_id, menu_date, status").in("property_id", ids).in("menu_date", todays),
    sb.from("qr_scans").select("property_id").in("property_id", ids).gte("scanned_at", since),
  ]);

  return props.map((p) => {
    const today = todayIn(p.timezone);
    const itemIds = new Set((items.data ?? []).filter((i) => i.property_id === p.id).map((i) => i.id));
    const rows = (avail.data ?? []).filter((a) => a.property_id === p.id && a.avail_date === today && itemIds.has(a.food_item_id));
    const available = rows.filter((r) => r.status === "available").length;
    const unavailable = rows.filter((r) => r.status === "unavailable").length;
    const b = (bm.data ?? []).find((m) => m.property_id === p.id && m.menu_date === today);
    return {
      id: p.id, name: p.name, city: p.city, slug: p.slug, status: p.status, today,
      qrCount: (qrs.data ?? []).filter((q) => q.property_id === p.id).length,
      items: itemIds.size, available, unavailable, notUpdated: itemIds.size - available - unavailable,
      breakfast: (b?.status as "published" | "draft") ?? "none",
      scans7d: (scans.data ?? []).filter((s) => s.property_id === p.id).length,
    };
  });
}
