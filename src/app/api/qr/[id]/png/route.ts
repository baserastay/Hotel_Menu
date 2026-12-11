import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { qrPng } from "@/lib/qr";
import { slugify } from "@/lib/utils";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await createClient();
  // RLS: only Super Admin / permitted property admins can read this QR
  const { data: qr } = await sb.from("qr_codes").select("code,name").eq("id", id).maybeSingle();
  if (!qr) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const buf = await qrPng(qr.code);
  const download = new URL(req.url).searchParams.has("download");
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=3600",
      ...(download ? { "Content-Disposition": `attachment; filename="qr-${slugify(qr.name)}.png"` } : {}),
    },
  });
}
