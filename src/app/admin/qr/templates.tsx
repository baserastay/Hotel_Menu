"use client";
import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** Designed QR posters. Everything is drawn as one SVG so it can be exported to PNG or printed. */
const W = 600, H = 850;
const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "'Helvetica Neue', Arial, sans-serif";

type Info = { name: string; city: string; qr: string };
type Tpl = { id: string; label: string; draw: (i: Info) => string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Hotel name, wrapped to at most two lines and shrunk to fit. */
function title(name: string, y: number, color: string, font = SERIF, max = 54, weight = 700, spacing = 0) {
  const words = name.trim().split(/\s+/);
  let lines = [name.trim()];
  if (name.length > 16 && words.length > 1) {
    let best = 1, diff = Infinity;
    for (let k = 1; k < words.length; k++) {
      const d = Math.abs(words.slice(0, k).join(" ").length - words.slice(k).join(" ").length);
      if (d < diff) { diff = d; best = k; }
    }
    lines = [words.slice(0, best).join(" "), words.slice(best).join(" ")];
  }
  const longest = Math.max(...lines.map((l) => l.length));
  const size = Math.min(max, Math.floor(880 / Math.max(longest, 1)));
  return lines.map((l, n) =>
    `<text x="${W / 2}" y="${y + n * size * 1.1}" text-anchor="middle" font-family="${font}" font-size="${size}" font-weight="${weight}" letter-spacing="${spacing}" fill="${color}">${esc(l)}</text>`).join("");
}
const text = (s: string, y: number, color: string, size: number, font = SANS, weight = 400, spacing = 0) =>
  `<text x="${W / 2}" y="${y}" text-anchor="middle" font-family="${font}" font-size="${size}" font-weight="${weight}" letter-spacing="${spacing}" fill="${color}">${esc(s)}</text>`;
/** QR on a white card so it always scans. */
const qr = (src: string, y: number, size = 300, radius = 24, stroke = "none", sw = 0) =>
  `<rect x="${(W - size - 40) / 2}" y="${y}" width="${size + 40}" height="${size + 40}" rx="${radius}" fill="#fff" stroke="${stroke}" stroke-width="${sw}"/>` +
  `<image href="${src}" x="${(W - size) / 2}" y="${y + 20}" width="${size}" height="${size}"/>`;
const grad = (id: string, a: string, b: string, vertical = false) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

const TEMPLATES: Tpl[] = [
  { id: "classic", label: "Classic Gold", draw: (i) => `
    <rect width="${W}" height="${H}" fill="#fbf7ef"/>
    <rect x="24" y="24" width="${W - 48}" height="${H - 48}" fill="none" stroke="#b08d57" stroke-width="3"/>
    <rect x="36" y="36" width="${W - 72}" height="${H - 72}" fill="none" stroke="#b08d57" stroke-width="1"/>
    ${text("WELCOME TO", 110, "#b08d57", 18, SANS, 600, 6)}${title(i.name, 175, "#1f2328")}
    ${text(i.city, 275, "#6b6f74", 20, SERIF)}
    ${qr(i.qr, 310, 300, 8, "#b08d57", 2)}
    ${text("Scan to view our menu", 720, "#1f2328", 28, SERIF, 700)}${text("FOOD  ·  BREAKFAST  ·  TODAY'S SPECIALS", 760, "#b08d57", 13, SANS, 600, 3)}` },
  { id: "navy", label: "Royal Navy", draw: (i) => `
    <defs>${grad("g-navy", "#14213d", "#0b1226", true)}</defs><rect width="${W}" height="${H}" fill="url(#g-navy)"/>
    <circle cx="${W / 2}" cy="-120" r="260" fill="none" stroke="#e5c07b" stroke-opacity=".35" stroke-width="2"/>
    <circle cx="${W / 2}" cy="-120" r="300" fill="none" stroke="#e5c07b" stroke-opacity=".2" stroke-width="2"/>
    ${text("✦  WELCOME  ✦", 120, "#e5c07b", 18, SANS, 600, 5)}${title(i.name, 190, "#ffffff")}
    ${text(i.city.toUpperCase(), 290, "#e5c07b", 16, SANS, 600, 6)}
    ${qr(i.qr, 320, 300, 20, "#e5c07b", 4)}
    ${text("Scan for our menu", 730, "#ffffff", 30, SERIF, 700)}${text("Bon appétit", 770, "#e5c07b", 18, SERIF, 400)}` },
  { id: "sunset", label: "Sunset Glow", draw: (i) => `
    <defs>${grad("g-sunset", "#ff7e5f", "#d6336c", true)}</defs><rect width="${W}" height="${H}" fill="url(#g-sunset)"/>
    <circle cx="520" cy="110" r="150" fill="#ffd166" fill-opacity=".35"/><circle cx="60" cy="800" r="180" fill="#fff" fill-opacity=".12"/>
    ${text("HELLO, HUNGRY?", 110, "#fff3e0", 18, SANS, 700, 5)}${title(i.name, 180, "#ffffff", SANS, 52, 800)}
    ${text(i.city, 280, "#fff3e0", 20, SANS, 500)}
    ${qr(i.qr, 315, 300, 32)}
    ${text("SCAN & ORDER", 725, "#ffffff", 32, SANS, 800, 4)}${text("Fresh food, made with love", 765, "#fff3e0", 18, SANS)}` },
  { id: "emerald", label: "Emerald Garden", draw: (i) => `
    <defs>${grad("g-emerald", "#0f5132", "#198754")}</defs><rect width="${W}" height="${H}" fill="url(#g-emerald)"/>
    ${[[40, 60, 70], [560, 160, 50], [80, 760, 90], [540, 800, 60]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r / 2}" transform="rotate(-35 ${x} ${y})" fill="#a3e635" fill-opacity=".25"/>`).join("")}
    ${text("WELCOME TO", 115, "#d9f99d", 18, SANS, 600, 6)}${title(i.name, 185, "#ffffff")}
    ${text(i.city, 285, "#d9f99d", 20, SERIF)}
    ${qr(i.qr, 318, 300, 150 / 3)}
    ${text("Scan to explore our menu", 728, "#ffffff", 28, SERIF, 700)}${text("Farm fresh  ·  Pure veg & non-veg", 768, "#d9f99d", 16, SANS)}` },
  { id: "neon", label: "Midnight Neon", draw: (i) => `
    <rect width="${W}" height="${H}" fill="#0d0d14"/>
    <rect x="30" y="30" width="${W - 60}" height="${H - 60}" rx="28" fill="none" stroke="#22d3ee" stroke-width="3"/>
    <rect x="42" y="42" width="${W - 84}" height="${H - 84}" rx="20" fill="none" stroke="#e879f9" stroke-width="2"/>
    ${text("WELCOME TO", 115, "#22d3ee", 18, SANS, 700, 6)}${title(i.name, 185, "#f5d0fe", SANS, 52, 800)}
    ${text(i.city.toUpperCase(), 285, "#22d3ee", 16, SANS, 600, 6)}
    ${qr(i.qr, 318, 300, 20, "#e879f9", 4)}
    ${text("SCAN FOR MENU", 728, "#ffffff", 32, SANS, 800, 5)}${text("open 24 × 7 for your cravings", 768, "#e879f9", 16, SANS)}` },
  { id: "coral", label: "Coral Pop", draw: (i) => `
    <rect width="${W}" height="${H}" fill="#ff6b6b"/>
    ${Array.from({ length: 48 }, (_, n) => `<circle cx="${30 + (n % 8) * 77}" cy="${30 + Math.floor(n / 8) * 158}" r="6" fill="#fff" fill-opacity=".25"/>`).join("")}
    <rect x="40" y="60" width="${W - 80}" height="${H - 120}" rx="36" fill="#fff"/>
    ${text("WELCOME TO", 125, "#ff6b6b", 18, SANS, 800, 6)}${title(i.name, 190, "#2b2d42", SANS, 50, 800)}
    ${text(i.city, 285, "#8d99ae", 20, SANS, 500)}
    ${qr(i.qr, 310, 300, 24, "#ffe3e3", 6)}
    ${text("Scan me for the menu!", 720, "#ff6b6b", 30, SANS, 800)}${text("Good food  ·  Good mood", 758, "#2b2d42", 17, SANS)}` },
  { id: "ocean", label: "Ocean Breeze", draw: (i) => `
    <defs>${grad("g-ocean", "#0077b6", "#00b4d8", true)}</defs><rect width="${W}" height="${H}" fill="url(#g-ocean)"/>
    <path d="M0 680 Q150 630 300 680 T600 680 V850 H0Z" fill="#90e0ef" fill-opacity=".35"/>
    <path d="M0 720 Q150 680 300 720 T600 720 V850 H0Z" fill="#caf0f8" fill-opacity=".35"/>
    ${text("WELCOME ABOARD", 110, "#caf0f8", 18, SANS, 700, 5)}${title(i.name, 180, "#ffffff")}
    ${text(i.city, 280, "#caf0f8", 20, SERIF)}
    ${qr(i.qr, 305, 290, 28)}
    ${text("Scan for our menu", 715, "#03045e", 30, SERIF, 700)}${text("Sea · Sand · Great food", 755, "#023e8a", 17, SANS, 600)}` },
  { id: "purple", label: "Royal Purple", draw: (i) => `
    <defs>${grad("g-purple", "#5a189a", "#9d4edd")}</defs><rect width="${W}" height="${H}" fill="url(#g-purple)"/>
    <path d="M0 0 L${W} 0 L${W} 90 Q${W / 2} 150 0 90Z" fill="#3c096c"/>
    ${text("♛", 70, "#ffd60a", 36, SERIF)}${text("WELCOME TO", 135, "#ffd60a", 17, SANS, 700, 6)}${title(i.name, 200, "#ffffff")}
    ${text(i.city, 295, "#e0aaff", 20, SERIF)}
    ${qr(i.qr, 325, 290, 24, "#ffd60a", 4)}
    ${text("Scan to view our menu", 730, "#ffffff", 28, SERIF, 700)}${text("A royal dining experience", 768, "#ffd60a", 17, SERIF)}` },
  { id: "mono", label: "Minimal Mono", draw: (i) => `
    <rect width="${W}" height="${H}" fill="#ffffff"/><rect width="${W}" height="16" fill="#111"/><rect y="${H - 16}" width="${W}" height="16" fill="#111"/>
    ${text("MENU", 100, "#111", 16, SANS, 700, 10)}<rect x="${W / 2 - 30}" y="118" width="60" height="3" fill="#111"/>
    ${title(i.name, 190, "#111", SANS, 52, 800, -1)}${text(i.city, 285, "#666", 18, SANS, 400, 2)}
    ${qr(i.qr, 312, 300, 0, "#111", 3)}
    ${text("SCAN TO VIEW", 725, "#111", 26, SANS, 800, 6)}${text("Food · Breakfast · Specials", 762, "#666", 16, SANS)}` },
  { id: "spice", label: "Spice Market", draw: (i) => `
    <rect width="${W}" height="${H}" fill="#7b1e1e"/>
    ${[0, 30, 60, 90, 120, 150].map((a) => `<ellipse cx="${W / 2}" cy="0" rx="230" ry="70" transform="rotate(${a} ${W / 2} 0)" fill="none" stroke="#f4a261" stroke-opacity=".3" stroke-width="2"/>`).join("")}
    ${[0, 30, 60, 90, 120, 150].map((a) => `<ellipse cx="${W / 2}" cy="${H}" rx="230" ry="70" transform="rotate(${a} ${W / 2} ${H})" fill="none" stroke="#f4a261" stroke-opacity=".3" stroke-width="2"/>`).join("")}
    ${text("~ SWAGAT HAI ~", 120, "#f4a261", 18, SANS, 700, 5)}${title(i.name, 188, "#fff4e0")}
    ${text(i.city, 285, "#f4a261", 20, SERIF)}
    ${qr(i.qr, 315, 290, 24, "#e9c46a", 5)}
    ${text("Scan for our menu", 718, "#fff4e0", 30, SERIF, 700)}${text("Authentic flavours · Made fresh", 756, "#e9c46a", 17, SANS)}` },
];

const svgFor = (t: Tpl, i: Info) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${t.draw(i)}</svg>`;

async function toDataUrl(url: string) {
  const blob = await (await fetch(url)).blob();
  return new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(blob); });
}

/** Renders an SVG poster to a PNG at the given scale. */
async function svgToPng(svg: string, scale = 3) {
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  await img.decode();
  const c = document.createElement("canvas");
  c.width = W * scale; c.height = H * scale;
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  return new Promise<Blob>((res) => c.toBlob((b) => res(b!), "image/png"));
}

export function QrTemplates({ qrId, name, city }: { qrId: string; name: string; city: string }) {
  const [qrData, setQrData] = useState<string | null>(null);
  const [sel, setSel] = useState(TEMPLATES[0].id);
  const [busy, setBusy] = useState(false);
  useEffect(() => { toDataUrl(`/api/qr/${qrId}/png`).then(setQrData).catch(() => toast.error("Could not load the QR image")); }, [qrId]);

  if (!qrData) return <p className="py-10 text-center text-sm text-muted">Loading designs…</p>;
  const info = { name, city, qr: qrData };
  const tpl = TEMPLATES.find((t) => t.id === sel)!;

  const download = async () => {
    setBusy(true);
    try {
      const blob = await svgToPng(svgFor(tpl, info));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `qr-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${tpl.id}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch { toast.error("Download failed"); } finally { setBusy(false); }
  };
  const print = () => {
    const w = window.open("", "_blank");
    if (!w) return toast.error("Allow pop-ups to print");
    w.document.write(`<!doctype html><title>${esc(name)}</title><style>@page{size:A5;margin:0}html,body{margin:0;height:100%;display:flex;align-items:center;justify-content:center}svg{width:100%;height:100vh}</style>${svgFor(tpl, info)}<script>onload=()=>{print()}</script>`);
    w.document.close();
  };

  return (
    <div className="grid gap-5 md:grid-cols-[1fr_260px]">
      <div className="grid max-h-[65vh] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
        {TEMPLATES.map((t) => (
          <button key={t.id} type="button" onClick={() => setSel(t.id)}
            className={`rounded-xl border-2 p-1.5 text-left transition ${sel === t.id ? "border-gold" : "border-transparent hover:border-line"}`}>
            <div className="overflow-hidden rounded-lg shadow-sm" dangerouslySetInnerHTML={{ __html: svgFor(t, info).replace(`width="${W}" height="${H}"`, 'width="100%"') }} />
            <p className="mt-1.5 text-center text-xs font-medium">{t.label}</p>
          </button>
        ))}
      </div>
      <div className="space-y-3">
        <div className="overflow-hidden rounded-xl border border-line shadow" dangerouslySetInnerHTML={{ __html: svgFor(tpl, info).replace(`width="${W}" height="${H}"`, 'width="100%"') }} />
        <p className="text-center text-sm font-medium">{tpl.label}</p>
        <Button className="w-full" loading={busy} onClick={download}><Download className="h-4 w-4" /> Download PNG</Button>
        <Button className="w-full" variant="outline" onClick={print}><Printer className="h-4 w-4" /> Print (A5)</Button>
      </div>
    </div>
  );
}
