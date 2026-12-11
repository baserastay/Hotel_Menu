import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isoDate } from "@/lib/schemas";
import { todayIn } from "@/lib/utils";
import type { Order } from "@/lib/types";

export type RecordFilters = { from: string; to: string; room: string; status: string; paid: string };
export const MAX_ROWS = 5000;

/** Reads filters from the URL. Defaults to the current month in the property's timezone. */
export function parseFilters(sp: Record<string, string | undefined>, tz: string): RecordFilters {
  const today = todayIn(tz);
  let from = sp.from && isoDate.safeParse(sp.from).success ? sp.from : `${today.slice(0, 8)}01`;
  let to = sp.to && isoDate.safeParse(sp.to).success ? sp.to : today;
  if (to < from) [from, to] = [to, from];
  // cap at about a year so one request stays fast
  const maxFrom = new Date(Date.parse(`${to}T00:00:00Z`) - 365 * 86400000).toISOString().slice(0, 10);
  if (from < maxFrom) from = maxFrom;
  return {
    from, to,
    room: (sp.room ?? "").trim().slice(0, 20),
    status: ["all", "delivered", "open", "rejected", "cancelled"].includes(sp.status ?? "") ? sp.status! : "all",
    paid: ["all", "paid", "unpaid"].includes(sp.paid ?? "") ? sp.paid! : "all",
  };
}

/** UTC instant of local midnight for a YYYY-MM-DD date in an IANA timezone. */
function localMidnight(date: string, tz: string) {
  const guess = Date.parse(`${date}T00:00:00Z`);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
  const asLocal = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return new Date(guess - (asLocal - guess)).toISOString();
}
const nextDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

export async function loadOrders(pid: string, tz: string, f: RecordFilters) {
  const sb = await createClient();
  let q = sb.from("orders").select("*, order_items(name,qty,price,line_total,is_veg)")
    .eq("property_id", pid)
    .gte("created_at", localMidnight(f.from, tz))
    .lt("created_at", localMidnight(nextDay(f.to), tz))
    .order("created_at", { ascending: false })
    .limit(MAX_ROWS);
  if (f.room) q = q.ilike("room_number", f.room.replace(/[%_]/g, ""));
  if (f.status === "open") q = q.in("status", ["placed", "accepted", "preparing"]);
  else if (f.status !== "all") q = q.eq("status", f.status);
  if (f.paid !== "all") q = q.eq("is_paid", f.paid === "paid").not("status", "in", "(rejected,cancelled)");
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Order[];
}

/** Local YYYY-MM-DD of an order, in the property's timezone. */
export const orderDay = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

export const itemsText = (o: Order) => o.order_items.map((i) => `${i.qty}x ${i.name}`).join(", ");

/** Revenue counts only orders that were not rejected or cancelled. */
export const counts = (o: Order) => o.status !== "rejected" && o.status !== "cancelled";

export function summarize(orders: Order[], tz: string) {
  const live = orders.filter(counts);
  const sum = (list: Order[], k: "subtotal" | "gst_amount" | "total") => list.reduce((s, o) => s + Number(o[k]), 0);
  const days = new Map<string, { orders: number; total: number; paid: number; unpaid: number }>();
  const rooms = new Map<string, { orders: number; total: number; unpaid: number; unpaidIds: string[]; last: string }>();
  const items = new Map<string, { qty: number; revenue: number }>();
  for (const o of live) {
    const d = days.get(orderDay(o.created_at, tz)) ?? { orders: 0, total: 0, paid: 0, unpaid: 0 };
    d.orders++; d.total += Number(o.total); if (o.is_paid) d.paid += Number(o.total); else d.unpaid += Number(o.total);
    days.set(orderDay(o.created_at, tz), d);
    const r = rooms.get(o.room_number) ?? { orders: 0, total: 0, unpaid: 0, unpaidIds: [], last: o.created_at };
    r.orders++; r.total += Number(o.total);
    if (!o.is_paid) { r.unpaid += Number(o.total); r.unpaidIds.push(o.id); }
    if (o.created_at > r.last) r.last = o.created_at;
    rooms.set(o.room_number, r);
    for (const i of o.order_items) {
      const it = items.get(i.name) ?? { qty: 0, revenue: 0 };
      it.qty += i.qty; it.revenue += Number(i.line_total);
      items.set(i.name, it);
    }
  }
  return {
    orders: live.length,
    subtotal: sum(live, "subtotal"), gst: sum(live, "gst_amount"), total: sum(live, "total"),
    paid: sum(live.filter((o) => o.is_paid), "total"), unpaid: sum(live.filter((o) => !o.is_paid), "total"),
    rejected: orders.filter((o) => o.status === "rejected").length,
    cancelled: orders.filter((o) => o.status === "cancelled").length,
    days: [...days].sort((a, b) => b[0].localeCompare(a[0])),
    rooms: [...rooms].sort((a, b) => b[1].unpaid - a[1].unpaid || a[0].localeCompare(b[0], undefined, { numeric: true })),
    topItems: [...items].sort((a, b) => b[1].qty - a[1].qty).slice(0, 15),
  };
}
