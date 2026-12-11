import { getSession, canAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/card";
import { SelectPropertyNotice } from "@/components/admin/shell";
import { CategoryManager } from "./manager";

export const metadata = { title: "Food categories" };
export default async function Categories() {
  const s = await getSession();
  if (!s.selectedId) return <SelectPropertyNotice />;
  if (!canAdmin(s, s.selectedId)) throw new Error("Forbidden");
  const sb = await createClient();
  const [{ data: cats }, { data: items }] = await Promise.all([
    sb.from("food_categories").select("*").eq("property_id", s.selectedId).is("deleted_at", null).order("display_order"),
    sb.from("food_items").select("category_id").eq("property_id", s.selectedId).is("deleted_at", null),
  ]);
  const counts: Record<string, number> = {};
  (items ?? []).forEach((i) => (counts[i.category_id] = (counts[i.category_id] ?? 0) + 1));
  return (
    <>
      <PageHeader title="Food categories" description={`${s.selected!.name}: categories are independent for each property`} />
      <CategoryManager pid={s.selectedId} categories={cats ?? []} counts={counts} />
    </>
  );
}
