import { notFound } from "next/navigation";
import { Clock } from "lucide-react";
import { createPublicClient } from "@/lib/supabase/server";
import { getPublicProperty } from "@/lib/public-data";
import { AvailabilityBadge, VegMark } from "@/components/ui/badge";
import { cn, fmtDate, fmtTime, inr, nowTimeIn, todayIn } from "@/lib/utils";
import type { BreakfastItem } from "@/lib/types";

export default async function Breakfast({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await getPublicProperty(slug);
  if (!d) notFound();
  const tz = d.property.timezone;
  const today = todayIn(tz);
  const sb = createPublicClient();
  // only a PUBLISHED menu for exactly today's date (property timezone)
  const { data: menu } = await sb.from("breakfast_menus").select("*").eq("property_id", d.property.id).eq("menu_date", today).eq("status", "published").maybeSingle();
  const { data: items } = menu ? await sb.from("breakfast_menu_items").select("*").eq("menu_id", menu.id).order("display_order") : { data: [] };
  const now = nowTimeIn(tz);
  const ended = menu && now >= menu.end_time.slice(0, 5);
  const before = menu && now < menu.start_time.slice(0, 5);

  return (
    <div className="pt-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">{fmtDate(today)}</p>
      <h2 className="mt-1 font-serif text-3xl">{menu?.title ?? "Today's Breakfast"}</h2>
      {!menu ? (
        <p className="mt-6 rounded-2xl border border-line bg-white p-6 text-center text-muted">Today&rsquo;s breakfast menu has not been updated yet.</p>
      ) : (
        <>
          <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm ring-1 ring-line"><Clock className="h-4 w-4 text-gold" /> Serving time: {fmtTime(menu.start_time)} – {fmtTime(menu.end_time)}</p>
          {ended && <p className="mt-4 rounded-2xl bg-slate-100 p-4 text-center text-sm font-medium text-slate-600">Breakfast service has ended for today.</p>}
          {before && <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-center text-sm text-amber-900">Breakfast will be served from {fmtTime(menu.start_time)}.</p>}
          {menu.notes && <p className="mt-3 text-sm text-muted">{menu.notes}</p>}
          <div className={cn("mt-5 space-y-3", ended && "opacity-60")}>
            {(items as BreakfastItem[] ?? []).map((i) => (
              <article key={i.id} className={cn("flex gap-4 rounded-2xl border border-line bg-white p-3", i.availability === "unavailable" && "opacity-60")}>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium"><VegMark veg={i.is_veg} />{i.name}</p>
                  {i.description && <p className="mt-1 text-sm text-muted">{i.description}</p>}
                  {i.price != null && <p className="mt-1 font-semibold text-gold-dark">{inr(i.price)}</p>}
                  <AvailabilityBadge status={i.availability} className="mt-2" />
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.image_url && <img src={i.image_url} alt={i.name} className="h-24 w-24 shrink-0 rounded-xl object-cover" />}
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
