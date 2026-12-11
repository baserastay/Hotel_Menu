"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3, BedDouble, Building2, Coffee, History, Info, LayoutDashboard, LogOut, Menu as MenuIcon, QrCode, Settings,
  ShoppingBag, Tags, ToggleRight, UtensilsCrossed, Users, X,
} from "lucide-react";
import { OrderAlerts } from "./order-alerts";
import { cn } from "@/lib/utils";
import { selectProperty } from "@/app/admin/_actions/context";

const icons = {
  overview: LayoutDashboard, building: Building2, qr: QrCode, tags: Tags, menu: UtensilsCrossed, toggle: ToggleRight,
  coffee: Coffee, users: Users, history: History, chart: BarChart3, settings: Settings, info: Info, orders: ShoppingBag, rooms: BedDouble,
};
export type NavItem = { href: string; label: string; icon: keyof typeof icons };

export function AdminShell({ nav, user, properties, selectedId, allowAll, children }: {
  nav: NavItem[]; user: { name: string; email: string; roleLabel: string };
  properties: { id: string; name: string; city: string }[]; selectedId: string | null; allowAll: boolean; children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  const switcher = (
    <select
      aria-label="Property"
      value={selectedId ?? ""}
      disabled={pending || (!allowAll && properties.length <= 1)}
      onChange={(e) => start(async () => { await selectProperty(e.target.value || null); router.refresh(); })}
      className="h-10 w-full max-w-xs rounded-lg border border-line bg-white px-3 text-sm font-medium outline-none focus:border-gold"
    >
      {allowAll && <option value="">All Properties</option>}
      {properties.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.city}</option>)}
    </select>
  );

  const sidebar = (
    <nav className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 py-5">
        <Link href="/admin" className="font-serif text-lg">Hotel Menu <span className="text-gold">Cloud</span></Link>
        <button className="md:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {nav.map((n) => {
          const Icon = icons[n.icon];
          const active = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
          return (
            <li key={n.href}>
              <Link href={n.href} onClick={() => setOpen(false)}
                className={cn("flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition",
                  active ? "bg-charcoal text-white" : "text-slate-600 hover:bg-sand hover:text-charcoal")}>
                <Icon className="h-4 w-4" /> {n.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-line p-4">
        <p className="truncate text-sm font-medium">{user.name}</p>
        <p className="truncate text-xs text-muted">{user.email}</p>
        <p className="mt-1 inline-block rounded bg-sand px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gold-dark">{user.roleLabel}</p>
        <form action="/auth/signout" method="post" className="mt-3">
          <button className="flex items-center gap-2 text-sm text-slate-600 hover:text-red-600"><LogOut className="h-4 w-4" /> Logout</button>
        </form>
      </div>
    </nav>
  );

  return (
    <div className="min-h-dvh md:pl-64">
      <OrderAlerts propertyId={selectedId} />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-white md:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 md:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/30" />
          <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>{sidebar}</aside>
        </div>
      )}
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-ivory/90 px-4 py-3 backdrop-blur md:px-8">
        <button className="md:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><MenuIcon className="h-5 w-5" /></button>
        <div className="flex flex-1 items-center gap-3">
          <span className="hidden text-xs font-semibold uppercase tracking-wide text-muted sm:inline">Property</span>
          {switcher}
          {pending && <span className="h-4 w-4 animate-spin rounded-full border-2 border-gold border-t-transparent" />}
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">{children}</main>
    </div>
  );
}

export function SelectPropertyNotice() {
  return (
    <div className="rounded-2xl border border-dashed border-gold/50 bg-white p-10 text-center">
      <p className="font-serif text-xl">Select a property</p>
      <p className="mt-1 text-sm text-muted">Use the property switcher at the top to choose which property to manage.</p>
    </div>
  );
}
