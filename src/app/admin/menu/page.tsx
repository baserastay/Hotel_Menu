import { getSession, canAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/card";
import { SelectPropertyNotice } from "@/components/admin/shell";
import { MenuManager } from "./manager";
import { todayIn } from "@/lib/utils";

export const metadata = { title: "Food menu" };
export default async function MenuPage() {
  const s = await getSession();
  if (!s.selectedId) return <SelectPropertyNotice />;
  const pid = s.selectedId;
  const sb = await createClient();
  const today = todayIn(s.selected!.timezone);
  const [{ data: cats }, { data: items }, { data: avail }] = await Promise.all([
    sb.from("food_categories").select("*").eq("property_id", pid).is("deleted_at", null).order("display_order"),
    sb.from("food_items").select("*").eq("property_id", pid).is("deleted_at", null).order("display_order").order("name"),
    sb.from("daily_food_availability").select("food_item_id,status").eq("property_id", pid).eq("avail_date", today),
  ]);
  const availability = Object.fromEntries((avail ?? []).map((a) => [a.food_item_id, a.status]));
  const editable = canAdmin(s, pid);
  return (
    <>
      <PageHeader title="Food menu" description={`${s.selected!.name}: ${items?.length ?? 0} items${editable ? "" : " (view only)"}`} />
      <MenuManager pid={pid} categories={cats ?? []} items={items ?? []} availability={availability} editable={editable} />
    </>
  );
}
