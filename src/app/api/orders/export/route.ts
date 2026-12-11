import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { itemsText, loadOrders, orderDay, parseFilters } from "@/lib/order-records";

const cell = (v: unknown) => {
  const s = String(v ?? "");
  // quote for CSV and stop spreadsheet formula injection from guest-typed text
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

/** CSV of the same orders the Records page shows (same filters). RLS limits it to the user's property. */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s.userId || !s.selectedId) return NextResponse.json({ error: "Select a property first" }, { status: 400 });
  const tz = s.selected!.timezone;
  const f = parseFilters(Object.fromEntries(new URL(req.url).searchParams), tz);
  const orders = await loadOrders(s.selectedId, tz, f);
  const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  const rows = [
    ["Date", "Time", "Order no", "Room", "Guest", "Phone", "Items", "Note", "Subtotal", "GST %", "GST", "Total", "Status", "Payment", "Reject reason"],
    ...orders.map((o) => [orderDay(o.created_at, tz), time(o.created_at), o.order_no, o.room_number, o.guest_name, o.guest_phone, itemsText(o), o.note,
      o.subtotal, o.gst_percent, o.gst_amount, o.total, o.status,
      o.status === "rejected" || o.status === "cancelled" ? "N/A" : o.is_paid ? "Paid" : "Unpaid", o.reject_reason]),
  ];
  const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");  // BOM so Excel shows ₹ and Hindi names correctly
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="orders-${s.selected!.slug}-${f.from}-to-${f.to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
