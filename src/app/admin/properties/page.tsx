import Link from "next/link";
import { requireSuper } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { PropertyRowActions } from "./row-actions";

export const metadata = { title: "Properties" };

export default async function PropertiesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireSuper();
  const { show } = await searchParams;
  const sb = await createClient();
  let q = sb.from("properties").select("*").order("name");
  if (show !== "archived") q = q.neq("status", "archived");
  const { data } = await q;
  return (
    <>
      <PageHeader title="Properties" description="Each property has its own menu, availability, breakfast, QR codes and staff."
        action={<Link href="/admin/properties/new" className="rounded-lg bg-charcoal px-4 py-2 text-sm font-medium text-white">+ Add new property</Link>} />
      <div className="mb-3 text-sm">
        <Link href={show === "archived" ? "/admin/properties" : "/admin/properties?show=archived"} className="text-gold-dark hover:underline">
          {show === "archived" ? "Hide archived" : "Show archived properties"}
        </Link>
      </div>
      <Card className="overflow-hidden">
        {!data?.length ? <EmptyState title="No properties yet" action={<Link className="text-gold-dark underline" href="/admin/properties/new">Add your first property</Link>} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-sand/40 text-left text-xs uppercase tracking-wide text-muted">
                <tr><th className="px-5 py-3">Property</th><th className="px-5 py-3">Location</th><th className="px-5 py-3">Menu URL</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {p.logo_url ? <img src={p.logo_url} alt="" className="h-9 w-9 rounded-lg object-cover" /> : <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sand font-serif text-gold-dark">{p.name[0]}</div>}
                        <span className="font-medium">{p.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-muted">{p.city}{p.state ? `, ${p.state}` : ""}</td>
                    <td className="px-5 py-3"><a href={`/menu/${p.slug}`} target="_blank" className="text-gold-dark hover:underline">/menu/{p.slug}</a></td>
                    <td className="px-5 py-3"><StatusBadge status={p.status} /></td>
                    <td className="px-5 py-3"><PropertyRowActions id={p.id} slug={p.slug} status={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
