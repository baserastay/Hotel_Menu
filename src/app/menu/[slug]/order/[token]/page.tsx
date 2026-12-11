import { notFound } from "next/navigation";
import { createPublicClient } from "@/lib/supabase/server";
import { uuid } from "@/lib/schemas";
import type { GuestOrder } from "@/lib/types";
import { OrderStatusView } from "./status";

export const metadata = { title: "Your order", robots: { index: false } };

export default async function OrderPage({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params;
  if (!uuid.safeParse(token).success) notFound();
  const { data } = await createPublicClient().rpc("guest_order", { p_token: token });
  const order = data as GuestOrder | null;
  if (!order || order.property.slug !== slug) notFound();
  return <OrderStatusView order={order} token={token} slug={slug} />;
}
