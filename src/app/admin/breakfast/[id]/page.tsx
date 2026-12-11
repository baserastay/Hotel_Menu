import { notFound } from "next/navigation";
import Link from "next/link";
import { getSession, canAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/card";
import { fmtDate, todayIn } from "@/lib/utils";
import { BreakfastEditor } from "./editor";
import type { BreakfastItem, BreakfastMenu } from "@/lib/types";

export default async function BreakfastEdit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  const sb = await createClient();
  // RLS limits this to properties the user can access
  const { data: menu } = await sb.from("breakfast_menus").select("*").eq("id", id).maybeSingle();
  if (!menu) notFound();
  if (!canAdmin(s, menu.property_id)) throw new Error("Forbidden");
  const { data: items } = await sb.from("breakfast_menu_items").select("*").eq("menu_id", id).order("display_order").order("created_at");
  const prop = s.properties.find((p) => p.id === menu.property_id)!;
  const today = todayIn(prop.timezone);
  return (
    <>
      <Link href="/admin/breakfast" className="text-sm text-gold-dark hover:underline">← All breakfast menus</Link>
      <PageHeader title={fmtDate(menu.menu_date)} description={`${prop.name}${menu.menu_date > today ? " · scheduled, goes live automatically on this date" : menu.menu_date < today ? " · past menu (history)" : " · today"}`} />
      <BreakfastEditor menu={menu as BreakfastMenu} items={(items ?? []) as BreakfastItem[]} />
    </>
  );
}
