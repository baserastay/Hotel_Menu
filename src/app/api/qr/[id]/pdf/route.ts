import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { qrPdf } from "@/lib/qr";
import { slugify } from "@/lib/utils";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await createClient();
  const { data: qr } = await sb.from("qr_codes").select("code,name,properties(name,city)").eq("id", id).maybeSingle();
  if (!qr) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const p = qr.properties as unknown as { name: string; city: string };
  try {
    const bytes = await qrPdf({ code: qr.code, propertyName: p.name, city: p.city, qrName: qr.name });
    return new NextResponse(new Uint8Array(bytes), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="qr-${slugify(p.name)}-${slugify(qr.name)}.pdf"` },
    });
  } catch {
    return NextResponse.json({ error: "Could not generate the PDF" }, { status: 500 });
  }
}
