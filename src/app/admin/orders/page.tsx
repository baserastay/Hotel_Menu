import { getSession, canAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/card";
import { SelectPropertyNotice } from "@/components/admin/shell";
import type { Order } from "@/lib/types";
import { OrdersBoard } from "./board";

export const metadata = { title: "Orders" };

export default async function OrdersPage() {
  const s = await getSession();
  if (!s.selectedId) return <SelectPropertyNotice />;
  const pid = s.selectedId;
  const sb = await createClient();
  const since = new Date(Date.now() - 2 * 86400000).toISOString();
  const admin = canAdmin(s, pid);
  const [{ data: orders }, { data: settings }, { data: priv }] = await Promise.all([
    // open orders of any age + everything from the last 48 h
    sb.from("orders").select("*, order_items(name,qty,price,line_total,is_veg)").eq("property_id", pid)
      .or(`status.in.(placed,accepted,preparing),created_at.gte.${since}`).order("created_at", { ascending: false }).limit(300),
    sb.from("property_settings").select("orders_enabled,orders_paused_message,gst_percent,gstin").eq("property_id", pid).single(),
    admin ? sb.from("property_private").select("order_alert_phone").eq("property_id", pid).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return (
    <>
      <PageHeader title="Orders" description={`${s.selected!.name}: guest orders from the QR menu. New orders appear here live.`} />
      <OrdersBoard key={pid} pid={pid} orders={(orders ?? []) as Order[]} canSettings={admin}
        settings={{ enabled: settings?.orders_enabled ?? true, message: settings?.orders_paused_message ?? "", alertPhone: priv?.order_alert_phone ?? "", gstPercent: Number(settings?.gst_percent ?? 0), gstin: settings?.gstin ?? "" }} />
    </>
  );
}
