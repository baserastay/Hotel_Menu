import "server-only";
import QRCode from "qrcode";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { siteUrl } from "@/lib/utils";

/** The permanent URL encoded in a QR. It never changes when menus change. */
export const qrTarget = (code: string) => `${siteUrl()}/q/${code}`;

export function qrPng(code: string, width = 1024) {
  return QRCode.toBuffer(qrTarget(code), { type: "png", width, margin: 2, errorCorrectionLevel: "H", color: { dark: "#1f2328", light: "#ffffff" } });
}

/** Print-ready A5 table card. */
export async function qrPdf(opts: { code: string; propertyName: string; city: string; qrName: string }) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([419.53, 595.28]); // A5 portrait
  const { width, height } = page.getSize();
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const serifBold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const gold = rgb(0.69, 0.553, 0.341);
  const ink = rgb(0.12, 0.137, 0.157);
  const safe = (s: string) => s.replace(/[^\x20-\x7E]/g, "");
  const center = (text: string, y: number, font: typeof sans, size: number, color = ink) => {
    const t = safe(text);
    page.drawText(t, { x: (width - font.widthOfTextAtSize(t, size)) / 2, y, size, font, color });
  };

  page.drawRectangle({ x: 18, y: 18, width: width - 36, height: height - 36, borderColor: gold, borderWidth: 1.2 });
  center("WELCOME TO", height - 70, sans, 9, gold);
  center(opts.propertyName, height - 100, serifBold, 24);
  center(opts.city, height - 120, serif, 12, rgb(0.42, 0.44, 0.46));
  const png = await pdf.embedPng(await qrPng(opts.code, 900));
  const size = 250;
  page.drawImage(png, { x: (width - size) / 2, y: height - 140 - size - 20, width: size, height: size });
  center("Scan to view today's menu", 170, serifBold, 16);
  center("Food menu  |  Breakfast  |  Live availability", 150, sans, 9, rgb(0.42, 0.44, 0.46));
  center(opts.qrName, 110, sans, 9, rgb(0.42, 0.44, 0.46));
  center(qrTarget(opts.code).replace(/^https?:\/\//, ""), 40, sans, 7, rgb(0.6, 0.6, 0.6));
  return pdf.save();
}
