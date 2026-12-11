"use client";
import * as React from "react";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

/** Resize + compress to WebP in the browser before uploading. */
async function compress(file: File, maxSide = 1200, quality = 0.82): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Compression failed"))), "image/webp", quality));
}

export function ImageUpload({ propertyId, folder, value, onChange, aspect = "aspect-[4/3]" }: {
  propertyId: string; folder: string; value: string | null; onChange: (url: string | null) => void; aspect?: string;
}) {
  const [busy, setBusy] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null);

  async function handle(file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return toast.error("Use a JPG, PNG or WebP image");
    if (file.size > 10 * 1024 * 1024) return toast.error("Image must be under 10 MB");
    setBusy(true);
    try {
      const blob = await compress(file);
      const path = `${propertyId}/${folder}/${crypto.randomUUID()}.webp`;
      const sb = createClient();
      const { error } = await sb.storage.from("media").upload(path, blob, { contentType: "image/webp", upsert: false });
      if (error) throw error;
      onChange(sb.storage.from("media").getPublicUrl(path).data.publicUrl);
      toast.success("Image uploaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-dashed border-line bg-sand/40 ${aspect}`}>
      {value ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="" className="h-full w-full object-cover" />
          <button type="button" onClick={() => onChange(null)} className="absolute right-2 top-2 rounded-full bg-white/90 p-1 shadow" aria-label="Remove image"><X className="h-4 w-4" /></button>
        </>
      ) : (
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex h-full w-full flex-col items-center justify-center gap-1 text-sm text-muted hover:text-charcoal">
          {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-gold border-t-transparent" /> : <ImagePlus className="h-6 w-6" />}
          {busy ? "Uploading…" : "Upload image"}
        </button>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && handle(e.target.files[0])} />
    </div>
  );
}
