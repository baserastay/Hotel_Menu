import Link from "next/link";
import { createPublicClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const sb = createPublicClient();
  const { data: properties } = await sb.from("properties").select("name, slug, city").eq("status", "active").order("name");
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-8 p-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">Hotel Menu Cloud</p>
        <h1 className="mt-2 font-serif text-4xl">Our properties</h1>
        <p className="mt-2 text-muted">Guests usually arrive by scanning the QR code at the hotel. You can also pick a property below.</p>
      </div>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
        {(properties ?? []).map((p) => (
          <li key={p.slug}>
            <Link href={`/menu/${p.slug}`} className="flex items-center justify-between px-5 py-4 hover:bg-sand/50">
              <span className="font-medium">{p.name}</span>
              <span className="text-sm text-muted">{p.city} →</span>
            </Link>
          </li>
        ))}
        {!properties?.length && <li className="px-5 py-8 text-center text-sm text-muted">No properties are published yet.</li>}
      </ul>
      <Link href="/login" className="text-sm text-gold-dark hover:underline">Staff sign in →</Link>
    </main>
  );
}
