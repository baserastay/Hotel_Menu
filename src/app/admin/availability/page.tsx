import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/card";
import { SelectPropertyNotice } from "@/components/admin/shell";
import { isoDate } from "@/lib/schemas";
import { fmtDate, todayIn } from "@/lib/utils";
import { AvailabilityBoard } from "./board";

export const metadata = { title: "Daily availability" };
export default async function AvailabilityPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const s = await getSession();
  if (!s.selectedId) return <SelectPropertyNotice />;
  const pid = s.selectedId;
  const today = todayIn(s.selected!.timezone);
  const sp = await searchParams;
  const date = sp.date && isoDate.safeParse(sp.date).success ? sp.date : today;
  const sb = await createClient();
  const [{ data: cats }, { data: items }, { data: rows }] = await Promise.all([
    sb.from("food_categories").select("id,name,display_order").eq("property_id", pid).is("deleted_at", null).order("display_order"),
    sb.from("food_items").select("id,name,category_id,is_veg,image_url").eq("property_id", pid).eq("is_active", true).is("deleted_at", null).order("display_order").order("name"),
    sb.from("daily_food_availability").select("food_item_id,status,updated_at,updated_by").eq("property_id", pid).eq("avail_date", date),
  ]);
  const ids = [...new Set((rows ?? []).map((r) => r.updated_by).filter(Boolean))] as string[];
  const { data: people } = ids.length ? await sb.from("profiles").select("id,full_name,email").in("id", ids) : { data: [] };
  const who = Object.fromEntries((people ?? []).map((p) => [p.id, p.full_name || p.email]));
  const state = Object.fromEntries((rows ?? []).map((r) => [r.food_item_id, { status: r.status, at: r.updated_at, by: r.updated_by ? who[r.updated_by] ?? "Staff" : "System" }]));
  return (
    <>
      <PageHeader title="Daily availability"
        description={`${s.selected!.name} · ${fmtDate(date)}${date === today ? " (today)" : date > today ? " (planned in advance)" : " (past date)"}`} />
      <AvailabilityBoard key={date} pid={pid} date={date} today={today} categories={cats ?? []} items={items ?? []} initial={state} />
    </>
  );
}
