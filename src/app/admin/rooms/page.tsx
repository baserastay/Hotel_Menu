import { getSession, canAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/card";
import { SelectPropertyNotice } from "@/components/admin/shell";
import { RoomsManager } from "./manager";

export const metadata = { title: "Rooms" };

export default async function RoomsPage() {
  const s = await getSession();
  if (!s.selectedId) return <SelectPropertyNotice />;
  const sb = await createClient();
  const { data } = await sb.from("rooms").select("id,room_number,is_active").eq("property_id", s.selectedId);
  const rooms = (data ?? []).sort((a, b) => a.room_number.localeCompare(b.room_number, undefined, { numeric: true }));
  return (
    <>
      <PageHeader title="Rooms" description={`${s.selected!.name}: guests pick their room from this list when they order.`} />
      <RoomsManager pid={s.selectedId} rooms={rooms} editable={canAdmin(s, s.selectedId)} />
    </>
  );
}
