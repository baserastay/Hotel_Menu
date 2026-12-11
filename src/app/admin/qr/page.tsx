import { getSession, canViewQr } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/card";
import { siteUrl } from "@/lib/utils";
import { QrManager } from "./manager";

export const metadata = { title: "QR codes" };
const PAGE = 25;

export default async function QrPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string; property?: string }> }) {
  const s = await getSession();
  const sp = await searchParams;
  // property admins only see their own property (RLS enforces this too)
  const allowed = s.properties.filter((p) => canViewQr(s, p.id));
  if (!allowed.length) throw new Error("Forbidden");
  const propFilter = s.isSuper ? (sp.property ?? s.selectedId ?? "") : (s.selectedId && canViewQr(s, s.selectedId) ? s.selectedId : allowed[0].id);
  const page = Math.max(1, Number(sp.page) || 1);

  const sb = await createClient();
  let q = sb.from("qr_codes").select("*", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (propFilter) q = q.eq("property_id", propFilter);
  if (sp.status === "active" || sp.status === "inactive") q = q.eq("status", sp.status);
  if (sp.q) q = q.ilike("name", `%${sp.q.replace(/[%,()]/g, "")}%`);
  const [{ data, count }, { data: existing }] = await Promise.all([q, sb.from("qr_codes").select("property_id")]);

  const ids = (data ?? []).map((r) => r.id);
  const { data: scans } = ids.length ? await sb.from("qr_scans").select("qr_id").in("qr_id", ids) : { data: [] };
  const scanCount: Record<string, number> = {};
  (scans ?? []).forEach((x) => (scanCount[x.qr_id] = (scanCount[x.qr_id] ?? 0) + 1));

  return (
    <>
      <PageHeader title={s.isSuper ? "QR code management" : "QR codes"} description="Each QR permanently points to its property's menu. Menu changes never need a new QR." />
      <QrManager
        canEdit={s.isSuper}
        takenIds={(existing ?? []).map((r) => r.property_id)}
        properties={allowed.map((p) => ({ id: p.id, name: p.name, slug: p.slug, city: p.city }))}
        rows={data ?? []} total={count ?? 0} page={page} pageSize={PAGE} scanCount={scanCount}
        filters={{ q: sp.q ?? "", status: sp.status ?? "", property: propFilter }}
        base={siteUrl()}
      />
    </>
  );
}
