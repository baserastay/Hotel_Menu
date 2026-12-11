import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/card";
import { SelectPropertyNotice } from "@/components/admin/shell";
import { loadOrders, MAX_ROWS, parseFilters, summarize } from "@/lib/order-records";
import { RecordsView } from "./view";

export const metadata = { title: "Order records" };

export default async function RecordsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await getSession();
  if (!s.selectedId) return <SelectPropertyNotice />;
  const tz = s.selected!.timezone;
  const filters = parseFilters(await searchParams, tz);
  const sb = await createClient();
  const [orders, { data: roomRows }, { data: setUp }] = await Promise.all([
    loadOrders(s.selectedId, tz, filters),
    // every room that has ever ordered, for the room dropdown
    sb.from("orders").select("room_number").eq("property_id", s.selectedId).order("room_number").limit(10000),
    sb.from("rooms").select("room_number").eq("property_id", s.selectedId),
  ]);
  const rooms = [...new Set([...(setUp ?? []), ...(roomRows ?? [])].map((r) => r.room_number))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return (
    <>
      <PageHeader title="Order records" description={`${s.selected!.name}: every guest order with amounts, items and payment status.`} />
      <RecordsView pid={s.selectedId} tz={tz} filters={filters} orders={orders} rooms={rooms} summary={summarize(orders, tz)} capped={orders.length >= MAX_ROWS} />
    </>
  );
}
