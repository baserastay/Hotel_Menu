import { redirect } from "next/navigation";
import { createPublicClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

/** Permanent QR entry point: /q/<code> → /menu/<slug>. Records an anonymous scan. */
export default async function QrRedirect({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const sb = createPublicClient();
  const { data } = await sb.rpc("resolve_qr", { p_code: code.slice(0, 32) });
  const row = Array.isArray(data) ? data[0] : null;
  if (row && row.qr_status === "active" && row.property_status === "active") {
    redirect(`/menu/${row.slug}`);
  }
  return (
    <main className="flex min-h-dvh items-center justify-center p-6 text-center">
      <div className="max-w-sm">
        <p className="text-4xl">✦</p>
        <h1 className="mt-4 font-serif text-2xl">This QR code is no longer active</h1>
        <p className="mt-2 text-muted">Please contact the reception desk for the current menu. We apologise for the inconvenience.</p>
      </div>
    </main>
  );
}
