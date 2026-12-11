"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Megaphone } from "lucide-react";
import { cn, fmtDate } from "@/lib/utils";
import type { Property } from "@/lib/types";

function Tabs({ slug }: { slug: string }) {
  const path = usePathname();
  const tabs = [
    { href: `/menu/${slug}`, label: "All-Day Menu" },
    { href: `/menu/${slug}/breakfast`, label: "Breakfast" },
    { href: `/menu/${slug}/info`, label: "Hotel Info" },
  ];
  return (
    <nav className="no-print sticky top-0 z-30 border-b border-line bg-ivory/90 backdrop-blur">
      <div className="mx-auto flex max-w-3xl">
        {tabs.map((t) => {
          const active = path === t.href;
          return (
            <Link key={t.href} href={t.href} scroll={false}
              className={cn("relative flex-1 py-3.5 text-center text-sm font-medium transition", active ? "text-charcoal" : "text-muted hover:text-charcoal")}>
              {t.label}
              {active && <span className="absolute inset-x-6 bottom-0 h-0.5 rounded-full bg-gold" />}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function MenuHeader({ property, welcome, today, slug, announcements }: { property: Property; welcome: string | null; today: string; slug: string; announcements: string[] }) {
  return (
    <>
      <header className="relative overflow-hidden bg-charcoal text-white">
        {property.cover_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={property.cover_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
        )}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(176,141,87,0.45),transparent_60%)]" />
        <div className="relative mx-auto max-w-3xl px-5 pb-8 pt-10">
          <div className="flex items-center gap-3">
            {property.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={property.logo_url} alt={`${property.name} logo`} className="h-12 w-12 rounded-xl bg-white object-contain p-1" />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-gold/60 font-serif text-xl text-gold">{property.name[0]}</div>
            )}
          </div>
          <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">{property.city}</p>
          <h1 className="mt-1 font-serif text-3xl leading-tight sm:text-4xl">{property.name}</h1>
          <p className="mt-2 text-sm text-white/70">{fmtDate(today)}</p>
          <p className="mt-4 max-w-md text-sm text-white/85">{welcome || "Welcome! Explore our freshly prepared food menu."}</p>
        </div>
      </header>
      <Tabs slug={slug} />
      {announcements.length > 0 && (
        <div className="mx-auto mt-4 max-w-3xl space-y-2 px-4">
          {announcements.map((a, i) => (
            <p key={i} className="flex items-start gap-2 rounded-xl border border-gold/30 bg-amber-50/60 px-4 py-3 text-sm text-amber-900">
              <Megaphone className="mt-0.5 h-4 w-4 shrink-0" /> {a}
            </p>
          ))}
        </div>
      )}
    </>
  );
}
