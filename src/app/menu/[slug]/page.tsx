import { notFound } from "next/navigation";
import { createPublicClient } from "@/lib/supabase/server";
import { getPublicProperty } from "@/lib/public-data";
import { todayIn } from "@/lib/utils";
import { MenuBrowser } from "@/components/menu/menu-browser";

export default async function AllDayMenu({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await getPublicProperty(slug);
  if (!d) notFound();
  const pid = d.property.id;
  const today = todayIn(d.property.timezone);
  const sb = createPublicClient();
  const [{ data: cats }, { data: items }, { data: avail }, { data: roomRows }] = await Promise.all([
    sb.from("food_categories").select("id,name,display_order").eq("property_id", pid).eq("is_active", true).is("deleted_at", null).order("display_order"),
    sb.from("food_items").select("*").eq("property_id", pid).eq("is_active", true).is("deleted_at", null).order("display_order").order("name"),
    // only TODAY's rows: yesterday's availability never carries over
    sb.from("daily_food_availability").select("food_item_id,status").eq("property_id", pid).eq("avail_date", today),
    sb.from("rooms").select("room_number").eq("property_id", pid).eq("is_active", true),
  ]);
  const rooms = (roomRows ?? []).map((r) => r.room_number).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const availability = Object.fromEntries((avail ?? []).map((a) => [a.food_item_id, a.status]));
  const ordering = { slug, enabled: d.settings?.orders_enabled ?? true, message: d.settings?.orders_paused_message ?? null, gstPercent: Number(d.settings?.gst_percent ?? 0), rooms };
  return <MenuBrowser categories={cats ?? []} items={items ?? []} availability={availability} ordering={ordering} />;
}
