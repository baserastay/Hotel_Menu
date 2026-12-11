import Link from "next/link";
import { getSession, canAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { SelectPropertyNotice } from "@/components/admin/shell";
import { fmtDate, fmtDateTime, fmtTime, todayIn } from "@/lib/utils";
import { NewBreakfastForm } from "./new-form";
import { BreakfastItemsAvailability } from "./items-availability";

export const metadata = { title: "Breakfast" };
export default async function BreakfastPage() {
  const s = await getSession();
  if (!s.selectedId) return <SelectPropertyNotice />;
  const pid = s.selectedId;
  const today = todayIn(s.selected!.timezone);
  const sb = await createClient();
  const isAdmin = canAdmin(s, pid);
  const [{ data: menus }, { data: settings }] = await Promise.all([
    sb.from("breakfast_menus").select("*").eq("property_id", pid).gte("menu_date", isAdmin ? todayIn(s.selected!.timezone, -14) : today).order("menu_date", { ascending: false }).limit(60),
    sb.from("property_settings").select("breakfast_start,breakfast_end").eq("property_id", pid).single(),
  ]);
  const todayMenu = (menus ?? []).find((m) => m.menu_date === today);
  const { data: todayItems } = todayMenu
    ? await sb.from("breakfast_menu_items").select("*").eq("menu_id", todayMenu.id).order("display_order")
    : { data: [] };
  const upcoming = (menus ?? []).filter((m) => m.menu_date > today).reverse();
  const past = (menus ?? []).filter((m) => m.menu_date < today);

  return (
    <>
      <PageHeader title="Breakfast" description={`${s.selected!.name} · each date has its own menu. Yesterday's menu is never shown as today's.`} />
      <Card className="mb-6">
        <CardHeader title={`Today · ${fmtDate(today)}`}
          description={todayMenu ? `${fmtTime(todayMenu.start_time)} – ${fmtTime(todayMenu.end_time)}` : "No breakfast menu for today yet"}
          action={todayMenu ? <div className="flex items-center gap-2"><StatusBadge status={todayMenu.status} />{isAdmin && <Link className="text-sm text-gold-dark hover:underline" href={`/admin/breakfast/${todayMenu.id}`}>Edit menu</Link>}</div> : null} />
        {todayMenu ? (
          <BreakfastItemsAvailability pid={pid} menuId={todayMenu.id} items={todayItems ?? []} />
        ) : (
          <EmptyState title="Today's breakfast menu has not been created" description={isAdmin ? "Create it below. Guests will see a 'not updated yet' notice until you publish." : "Ask your property admin to publish today's breakfast."} />
        )}
      </Card>

      {isAdmin && (
        <>
          <Card className="mb-6">
            <CardHeader title="Create or schedule a breakfast menu" description="Prepare future dates in advance. Published future menus go live automatically on their date, in the property's timezone." />
            <div className="p-5">
              <NewBreakfastForm pid={pid} defaultDate={todayMenu ? todayIn(s.selected!.timezone, 1) : today} min={today}
                start={settings?.breakfast_start?.slice(0, 5) ?? "07:30"} end={settings?.breakfast_end?.slice(0, 5) ?? "10:30"}
                templates={(menus ?? []).map((m) => ({ id: m.id, label: `${fmtDate(m.menu_date, { day: "numeric", month: "short" })}: ${m.title}` }))} />
            </div>
          </Card>
          <MenuList title="Scheduled" menus={upcoming} empty="Nothing scheduled yet." />
          <MenuList title="Publishing history (last 14 days)" menus={past} empty="No past menus." />
        </>
      )}
    </>
  );
}

function MenuList({ title, menus, empty }: { title: string; menus: { id: string; menu_date: string; title: string; start_time: string; end_time: string; status: string; published_at: string | null }[]; empty: string }) {
  return (
    <Card className="mb-6">
      <CardHeader title={title} />
      <ul className="divide-y divide-line">
        {menus.map((m) => (
          <li key={m.id}>
            <Link href={`/admin/breakfast/${m.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-sand/30">
              <span><span className="font-medium">{fmtDate(m.menu_date, { weekday: "short", day: "numeric", month: "short" })}</span> <span className="text-muted">· {m.title} · {fmtTime(m.start_time)}–{fmtTime(m.end_time)}</span></span>
              <span className="flex items-center gap-2 text-xs text-muted">{m.published_at && `published ${fmtDateTime(m.published_at)}`}<StatusBadge status={m.status} /></span>
            </Link>
          </li>
        ))}
        {!menus.length && <li className="px-5 py-6 text-sm text-muted"><Badge>{empty}</Badge></li>}
      </ul>
    </Card>
  );
}
