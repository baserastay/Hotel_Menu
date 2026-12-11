import Link from "next/link";
import { getSession, canAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fmtDateTime } from "@/lib/utils";
import { LogDetails } from "./details";

export const metadata = { title: "Activity logs" };
const PAGE = 50;
const ENTITIES = ["daily_food_availability", "food_items", "food_categories", "breakfast_menus", "breakfast_menu_items", "qr_codes", "properties", "property_members", "property_settings", "hotel_announcements"];

export default async function LogsPage({ searchParams }: { searchParams: Promise<{ page?: string; entity?: string }> }) {
  const s = await getSession();
  const sp = await searchParams;
  if (!s.isSuper && !(s.selectedId && canAdmin(s, s.selectedId))) throw new Error("Forbidden");
  const page = Math.max(1, Number(sp.page) || 1);
  const sb = await createClient();
  let q = sb.from("activity_logs").select("*", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (s.selectedId) q = q.eq("property_id", s.selectedId);
  if (sp.entity && ENTITIES.includes(sp.entity)) q = q.eq("entity", sp.entity);
  const { data, count } = await q;
  const names = Object.fromEntries(s.properties.map((p) => [p.id, p.name]));
  const link = (p: Record<string, string | number | undefined>) => `/admin/logs?${new URLSearchParams(Object.entries({ entity: sp.entity, ...p }).filter(([, v]) => v).map(([k, v]) => [k, String(v)]))}`;

  return (
    <>
      <PageHeader title={s.isSuper ? "Activity logs" : "Activity history"} description={`${s.selected ? s.selected.name : "All properties"} · read-only audit trail`} />
      <div className="mb-4 flex flex-wrap gap-2 text-xs">
        <Link href={link({ entity: undefined })}><Badge tone={!sp.entity ? "gold" : "neutral"}>All</Badge></Link>
        {ENTITIES.map((e) => <Link key={e} href={link({ entity: e, page: undefined })}><Badge tone={sp.entity === e ? "gold" : "neutral"}>{e.replaceAll("_", " ")}</Badge></Link>)}
      </div>
      <Card className="overflow-hidden">
        {!data?.length ? <EmptyState title="No activity recorded" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-sand/40 text-left text-xs uppercase tracking-wide text-muted">
                <tr><th className="px-4 py-3">When</th><th className="px-4 py-3">User</th><th className="px-4 py-3">Property</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Change</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.map((l) => (
                  <tr key={l.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">{fmtDateTime(l.created_at)}</td>
                    <td className="px-4 py-3">{l.user_name}</td>
                    <td className="px-4 py-3">{l.property_id ? names[l.property_id] ?? "—" : "—"}</td>
                    <td className="px-4 py-3"><p>{l.summary}</p><p className="text-xs text-muted">{l.action} · {l.entity}</p></td>
                    <td className="px-4 py-3"><LogDetails oldV={l.old_value} newV={l.new_value} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(count ?? 0) > PAGE && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
            <span className="text-muted">Page {page} of {Math.ceil((count ?? 0) / PAGE)}</span>
            <div className="flex gap-3">
              {page > 1 && <Link className="text-gold-dark" href={link({ page: page - 1 })}>← Previous</Link>}
              {page * PAGE < (count ?? 0) && <Link className="text-gold-dark" href={link({ page: page + 1 })}>Next →</Link>}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
