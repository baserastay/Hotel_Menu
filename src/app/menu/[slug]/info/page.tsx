import { notFound } from "next/navigation";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { getPublicProperty } from "@/lib/public-data";
import { fmtTime } from "@/lib/utils";

export default async function Info({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await getPublicProperty(slug);
  if (!d) notFound();
  const p = d.property, s = d.settings;
  const rows = [
    p.address && { icon: MapPin, label: "Address", value: [p.address, p.city, p.state].filter(Boolean).join(", ") },
    s?.reception_number && { icon: Phone, label: "Reception", value: s.reception_number, href: `tel:${s.reception_number}` },
    p.contact_number && { icon: Phone, label: "Contact", value: p.contact_number, href: `tel:${p.contact_number}` },
    p.email && { icon: Mail, label: "Email", value: p.email, href: `mailto:${p.email}` },
    s?.restaurant_timings && { icon: Clock, label: "Restaurant timings", value: s.restaurant_timings },
    s && { icon: Clock, label: "Breakfast (usual)", value: `${fmtTime(s.breakfast_start)} – ${fmtTime(s.breakfast_end)}` },
  ].filter(Boolean) as { icon: typeof Clock; label: string; value: string; href?: string }[];
  return (
    <div className="pt-6">
      <h2 className="font-serif text-3xl">About {p.name}</h2>
      {p.description && <p className="mt-3 text-muted">{p.description}</p>}
      <ul className="mt-6 divide-y divide-line rounded-2xl border border-line bg-white">
        {rows.map((r) => (
          <li key={r.label} className="flex gap-3 p-4">
            <r.icon className="mt-0.5 h-4 w-4 text-gold" />
            <div><p className="text-xs uppercase tracking-wide text-muted">{r.label}</p>{r.href ? <a href={r.href} className="font-medium text-gold-dark">{r.value}</a> : <p className="font-medium">{r.value}</p>}</div>
          </li>
        ))}
      </ul>
      {s?.checkin_info && <p className="mt-4 rounded-2xl bg-white p-4 text-sm ring-1 ring-line"><b>Check-in:</b> {s.checkin_info}</p>}
    </div>
  );
}
