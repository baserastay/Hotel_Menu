import type { Metadata } from "next";
import { getPublicProperty } from "@/lib/public-data";
import { MenuHeader } from "@/components/menu/header";
import { LiveRefresh } from "@/components/menu/live-refresh";
import { todayIn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const d = await getPublicProperty(slug);
  if (!d) return { title: "Menu unavailable", robots: { index: false } };
  return {
    title: `${d.property.name} · Menu`,
    description: d.property.description ?? `Today's food menu and breakfast at ${d.property.name}, ${d.property.city}.`,
    openGraph: { title: `${d.property.name} · Menu`, images: d.property.cover_url ? [d.property.cover_url] : undefined },
  };
}

export default async function MenuLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await getPublicProperty(slug);
  if (!d) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-6 text-center">
        <div className="max-w-sm">
          <p className="text-4xl text-gold">✦</p>
          <h1 className="mt-4 font-serif text-2xl">This menu is currently unavailable</h1>
          <p className="mt-2 text-muted">Please contact the reception desk for assistance.</p>
        </div>
      </main>
    );
  }
  const today = todayIn(d.property.timezone);
  const ann = d.announcements.filter((a) => (!a.starts_on || a.starts_on <= today) && (!a.ends_on || a.ends_on >= today));
  return (
    <div className="min-h-dvh bg-ivory">
      <LiveRefresh propertyId={d.property.id} />
      <MenuHeader property={d.property} welcome={d.settings?.welcome_message ?? null} today={today} slug={slug} announcements={ann.map((a) => a.message)} />
      <div className="mx-auto max-w-3xl px-4 pb-24">{children}</div>
      <footer className="no-print border-t border-line py-8 text-center text-xs text-muted">
        {d.property.name} · {d.property.city}{d.settings?.reception_number ? ` · Reception ${d.settings.reception_number}` : ""}
      </footer>
    </div>
  );
}
