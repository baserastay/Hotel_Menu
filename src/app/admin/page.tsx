import Link from "next/link";
import { getSession, canAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { propertyStats } from "@/lib/stats";
import { Card, CardHeader, PageHeader, StatCard } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { fmtDate, fmtDateTime } from "@/lib/utils";

export const metadata = { title: "Overview" };

export default async function Overview() {
  const s = await getSession();
  const sb = await createClient();
  const { data: full } = await sb.from("properties").select("id,name,city,slug,status,timezone")
    .in("id", s.properties.map((p) => p.id)).order("name");
  const scope = s.selectedId ? (full ?? []).filter((p) => p.id === s.selectedId) : (full ?? []);
  const stats = await propertyStats(scope);
  const sum = (k: "qrCount" | "items" | "available" | "unavailable" | "notUpdated") => stats.reduce((a, b) => a + b[k], 0);

  const logsQ = sb.from("activity_logs").select("id, user_name, summary, created_at, property_id").order("created_at", { ascending: false }).limit(8);
  const { data: logs } = s.selectedId ? await logsQ.eq("property_id", s.selectedId) : await logsQ;
  const showLogs = s.isSuper || (s.selectedId && canAdmin(s, s.selectedId));
  const names = Object.fromEntries(s.properties.map((p) => [p.id, p.name]));

  if (!s.selectedId) {
    return (
      <>
        <PageHeader title="All properties" description={`Combined overview of all ${stats.length} properties`}
          action={<Link href="/admin/properties/new" className="rounded-lg bg-charcoal px-4 py-2 text-sm font-medium text-white hover:bg-black">+ Add property</Link>} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total properties" value={stats.length} />
          <StatCard label="Active properties" value={stats.filter((x) => x.status === "active").length} tone="green" />
          <StatCard label="Active QR codes" value={sum("qrCount")} tone="gold" />
          <StatCard label="Total food items" value={sum("items")} />
          <StatCard label="Available today" value={sum("available")} tone="green" />
          <StatCard label="Unavailable today" value={sum("unavailable")} tone="red" />
          <StatCard label="Properties not updated" value={stats.filter((x) => x.items > 0 && x.notUpdated === x.items).length} tone="grey" hint="No availability set yet today" />
          <StatCard label="Breakfasts published today" value={stats.filter((x) => x.breakfast === "published").length} tone="gold" />
        </div>
        <Card className="mt-6 overflow-hidden">
          <CardHeader title="Property overview" description="Live figures for each property, based on its own local date" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-sand/40 text-left text-xs uppercase tracking-wide text-muted">
                <tr><th className="px-5 py-3">Property</th><th className="px-5 py-3">Location</th><th className="px-5 py-3">QR codes</th><th className="px-5 py-3">Available</th><th className="px-5 py-3">Unavailable</th><th className="px-5 py-3">Not updated</th><th className="px-5 py-3">Breakfast</th><th className="px-5 py-3">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {stats.map((p) => (
                  <tr key={p.id} className="hover:bg-sand/20">
                    <td className="px-5 py-3 font-medium"><Link className="hover:text-gold-dark" href={`/admin/properties/${p.id}`}>{p.name}</Link></td>
                    <td className="px-5 py-3 text-muted">{p.city}</td>
                    <td className="px-5 py-3 tabular-nums">{p.qrCount}</td>
                    <td className="px-5 py-3 tabular-nums text-green-700">{p.available}</td>
                    <td className="px-5 py-3 tabular-nums text-red-700">{p.unavailable}</td>
                    <td className="px-5 py-3 tabular-nums text-slate-500">{p.notUpdated}</td>
                    <td className="px-5 py-3">{p.breakfast === "none" ? <Badge>Not set</Badge> : <StatusBadge status={p.breakfast} />}</td>
                    <td className="px-5 py-3"><StatusBadge status={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <RecentActivity logs={logs ?? []} names={names} />
      </>
    );
  }

  const p = stats[0];
  const prop = s.selected!;
  return (
    <>
      <PageHeader title={prop.name} description={`${prop.city} · ${p ? fmtDate(p.today) : ""}`}
        action={<a href={`/menu/${prop.slug}`} target="_blank" className="rounded-lg border border-line bg-white px-4 py-2 text-sm hover:bg-sand">View guest menu ↗</a>} />
      {p && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Food items" value={p.items} />
          <StatCard label="Available today" value={p.available} tone="green" />
          <StatCard label="Unavailable today" value={p.unavailable} tone="red" />
          <StatCard label="Not updated" value={p.notUpdated} tone="grey" hint={p.notUpdated ? "Update before guests order" : "All items updated"} />
          <StatCard label="Today's breakfast" value={p.breakfast === "none" ? "Not set" : p.breakfast === "published" ? "Published" : "Draft"} tone={p.breakfast === "published" ? "green" : "grey"} />
          <StatCard label="Active QR codes" value={p.qrCount} tone="gold" />
          <StatCard label="QR scans (7 days)" value={p.scans7d} />
        </div>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/admin/availability" className="rounded-lg bg-green-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-green-700">Update today&rsquo;s availability</Link>
        <Link href="/admin/breakfast" className="rounded-lg border border-line bg-white px-4 py-2.5 text-sm hover:bg-sand">Manage breakfast</Link>
      </div>
      {showLogs && <RecentActivity logs={logs ?? []} names={names} />}
    </>
  );
}

function RecentActivity({ logs, names }: { logs: { id: number; user_name: string | null; summary: string | null; created_at: string; property_id: string | null }[]; names: Record<string, string> }) {
  return (
    <Card className="mt-6">
      <CardHeader title="Recent activity" action={<Link href="/admin/logs" className="text-sm text-gold-dark hover:underline">View all</Link>} />
      <ul className="divide-y divide-line">
        {logs.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
            <span><span className="font-medium">{l.user_name}</span> · {l.summary}</span>
            <span className="text-xs text-muted">{l.property_id ? names[l.property_id] + " · " : ""}{fmtDateTime(l.created_at)}</span>
          </li>
        ))}
        {!logs.length && <li className="px-5 py-8 text-center text-sm text-muted">No activity yet.</li>}
      </ul>
    </Card>
  );
}
