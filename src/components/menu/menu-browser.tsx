"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Printer, RefreshCw, Search, Sparkles } from "lucide-react";
import { AvailabilityBadge, VegMark } from "@/components/ui/badge";
import { cn, inr } from "@/lib/utils";
import { CartBar, QtyControl, useCart, type Ordering } from "./cart";
import type { Availability, FoodItem } from "@/lib/types";

export function MenuBrowser({ categories, items, availability, ordering }: { categories: { id: string; name: string }[]; items: FoodItem[]; availability: Record<string, string>; ordering: Ordering }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [veg, setVeg] = useState<"all" | "veg" | "nonveg">("all");
  const [spin, setSpin] = useState(false);
  const shown = useMemo(() => items.filter((i) =>
    (!q || `${i.name} ${i.description ?? ""}`.toLowerCase().includes(q.toLowerCase())) &&
    (veg === "all" || (veg === "veg" ? i.is_veg : !i.is_veg))), [items, q, veg]);
  const groups = categories.map((c) => ({ ...c, items: shown.filter((i) => i.category_id === c.id) })).filter((g) => g.items.length);
  const specials = items.filter((i) => i.is_special || i.is_featured);
  const st = (id: string) => (availability[id] as Availability) ?? null;
  // orderable = on the menu and not marked unavailable today
  const orderable = useMemo(() => new Map(items.filter((i) => availability[i.id] !== "unavailable").map((i) => [i.id, i])), [items, availability]);
  const { cart, change, clear } = useCart(ordering.slug, orderable);
  const canOrder = (id: string) => ordering.enabled && orderable.has(id);

  return (
    <div className="pt-4">
      <div className="no-print sticky top-[49px] z-20 -mx-4 space-y-3 bg-ivory/95 px-4 pb-3 pt-1 backdrop-blur">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search dishes" className="h-10 w-full rounded-full border border-line bg-white pl-9 pr-3 text-sm outline-none focus:border-gold" />
          </div>
          <button aria-label="Refresh" onClick={() => { setSpin(true); router.refresh(); setTimeout(() => setSpin(false), 800); }} className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white"><RefreshCw className={cn("h-4 w-4", spin && "animate-spin")} /></button>
          <button aria-label="Print" onClick={() => window.print()} className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white"><Printer className="h-4 w-4" /></button>
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {(["all", "veg", "nonveg"] as const).map((v) => (
            <button key={v} onClick={() => setVeg(v)} className={cn("shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold", veg === v ? "border-charcoal bg-charcoal text-white" : "border-line bg-white")}>
              {v === "all" ? "All" : v === "veg" ? "● Veg" : "● Non-veg"}
            </button>
          ))}
          <span className="mx-1 w-px shrink-0 bg-line" />
          {groups.map((g) => <a key={g.id} href={`#cat-${g.id}`} className="shrink-0 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium hover:border-gold">{g.name}</a>)}
        </div>
      </div>

      {!q && veg === "all" && specials.length > 0 && (
        <section className="mt-4">
          <h2 className="flex items-center gap-2 font-serif text-xl"><Sparkles className="h-4 w-4 text-gold" /> Today&rsquo;s specials</h2>
          <div className="no-scrollbar -mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-1">
            {specials.map((i) => (
              <div key={i.id} className={cn("w-56 shrink-0 overflow-hidden rounded-2xl border border-line bg-white", st(i.id) === "unavailable" && "opacity-60")}>
                <Img item={i} className="aspect-[4/3]" />
                <div className="p-3"><p className="flex items-center gap-2 font-medium"><VegMark veg={i.is_veg} />{i.name}</p><p className="mt-1 text-sm text-gold-dark">{inr(i.price)}</p><AvailabilityBadge status={st(i.id)} className="mt-2" />{canOrder(i.id) && <div><QtyControl qty={cart[i.id] ?? 0} onChange={(d) => change(i.id, d)} name={i.name} /></div>}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {groups.map((g) => (
        <section key={g.id} id={`cat-${g.id}`} className="mt-8 scroll-mt-32">
          <h2 className="font-serif text-2xl">{g.name}</h2>
          <div className="mt-3 space-y-3">
            {g.items.map((i) => {
              const s = st(i.id);
              return (
                <article key={i.id} className={cn("animate-fade-up flex gap-4 rounded-2xl border border-line bg-white p-3 shadow-[0_2px_10px_rgba(0,0,0,0.03)]", s === "unavailable" && "opacity-60")}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2"><VegMark veg={i.is_veg} /><h3 className="font-medium leading-snug">{i.name}</h3></div>
                    {i.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{i.description}</p>}
                    <p className="mt-2 font-semibold text-gold-dark">{inr(i.price)}</p>
                    <AvailabilityBadge status={s} className="mt-2" />
                    {canOrder(i.id) && <div><QtyControl qty={cart[i.id] ?? 0} onChange={(d) => change(i.id, d)} name={i.name} /></div>}
                  </div>
                  <Img item={i} className="h-24 w-24 shrink-0 rounded-xl sm:h-28 sm:w-28" />
                </article>
              );
            })}
          </div>
        </section>
      ))}
      <CartBar ordering={ordering} items={orderable} cart={cart} change={change} clear={clear} />
      {!groups.length && <p className="mt-16 text-center text-muted">{items.length ? "No dishes match your search." : "The menu is being prepared. Please check back soon."}</p>}
    </div>
  );
}

function Img({ item, className }: { item: FoodItem; className?: string }) {
  return item.image_url
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={item.image_url} alt={item.name} loading="lazy" className={cn("object-cover", className)} />
    : <div className={cn("flex items-center justify-center bg-gradient-to-br from-sand to-[#e9dfcc] font-serif text-3xl text-gold/70", className)}>{item.name[0]}</div>;
}
