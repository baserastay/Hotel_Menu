import { requireSuper } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader, PageHeader } from "@/components/ui/card";
import { fmtDate, todayIn } from "@/lib/utils";

export const metadata = { title: "Reports" };

export default async function Reports() {
  const s = await requireSuper();
  const sb = await createClient();
  const props = s.selectedId ? s.properties.filter((p) => p.id === s.selectedId) : s.properties;
  const ids = props.map((p) => p.id);
  const tz = props[0]?.timezone ?? "Asia/Kolkata";
  const days = Array.from({ length: 14 }, (_, i) => todayIn(tz, -13 + i));
  const since30 = new Date(Date.now() - 30 * 86400000).toISOString();

  const [{ data: avail }, { data: scans }, { data: qrs }, { data: bms }] = await Promise.all([
    sb.from("daily_food_availability").select("property_id,avail_date,status").in("property_id", ids).gte("avail_date", days[0]).limit(20000),
    sb.from("qr_scans").select("qr_id,property_id,scanned_at").in("property_id", ids).gte("scanned_at", since30).limit(50000),
    sb.from("qr_codes").select("id,name,property_id").in("property_id", ids),
    sb.from("breakfast_menus").select("property_id,menu_date,status").in("property_id", ids).gte("menu_date", days[0]),
  ]);

  const scanByQr: Record<string, number> = {};
  (scans ?? []).forEach((x) => (scanByQr[x.qr_id] = (scanByQr[x.qr_id] ?? 0) + 1));
  const topQr = (qrs ?? []).map((q) => ({ ...q, n: scanByQr[q.id] ?? 0 })).sort((a, b) => b.n - a.n).slice(0, 15);
  const maxScan = Math.max(1, ...topQr.map((q) => q.n));

  return (
    <>
      <PageHeader title="Reports" description={`${s.selected?.name ?? "All properties"} · availability history, breakfast publishing and QR usage`} />
      <Card className="mb-6 overflow-hidden">
        <CardHeader title="Availability history (14 days)" description="Items marked available / unavailable per day. A blank cell means availability was never updated that day." />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-sand/40 text-muted"><tr><th className="px-3 py-2 text-left">Property</th>{days.map((d) => <th key={d} className="px-2 py-2">{fmtDate(d, { day: "numeric", month: "short" })}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {props.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap px-3 py-2 font-medium">{p.name}</td>
                  {days.map((d) => {
                    const rows = (avail ?? []).filter((a) => a.property_id === p.id && a.avail_date === d);
                    const a = rows.filter((r) => r.status === "available").length, u = rows.length - a;
                    return <td key={d} className="px-2 py-2 text-center tabular-nums">{rows.length ? <><span className="text-green-700">{a}</span>/<span className="text-red-700">{u}</span></> : <span className="text-slate-300">·</span>}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card className="mb-6 overflow-hidden">
        <CardHeader title="Breakfast publishing (14 days)" description="P = published, D = draft, blank = no menu" />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-sand/40 text-muted"><tr><th className="px-3 py-2 text-left">Property</th>{days.map((d) => <th key={d} className="px-2 py-2">{fmtDate(d, { day: "numeric", month: "short" })}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {props.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap px-3 py-2 font-medium">{p.name}</td>
                  {days.map((d) => {
                    const b = (bms ?? []).find((m) => m.property_id === p.id && m.menu_date === d);
                    return <td key={d} className="px-2 py-2 text-center">{b ? <span className={b.status === "published" ? "font-bold text-green-700" : "text-amber-700"}>{b.status === "published" ? "P" : "D"}</span> : <span className="text-slate-300">·</span>}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card>
        <CardHeader title="QR scans (last 30 days)" description={`${scans?.length ?? 0} scans in total. Only the time of each scan is stored, with no guest data.`} />
        <ul className="space-y-2 p-5">
          {topQr.map((q) => (
            <li key={q.id} className="grid grid-cols-[minmax(0,14rem)_1fr_3rem] items-center gap-3 text-sm">
              <span className="truncate">{props.find((p) => p.id === q.property_id)?.name} · {q.name}</span>
              <span className="h-2.5 rounded-full bg-sand"><span className="block h-full rounded-full bg-gold" style={{ width: `${(q.n / maxScan) * 100}%` }} /></span>
              <span className="text-right tabular-nums">{q.n}</span>
            </li>
          ))}
          {!topQr.length && <li className="text-sm text-muted">No QR codes yet.</li>}
        </ul>
      </Card>
    </>
  );
}
