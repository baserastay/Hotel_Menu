import { getSession, canAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui/card";
import { SelectPropertyNotice } from "@/components/admin/shell";
import { HotelInfoEditor } from "@/components/admin/hotel-info-editor";
import { RenameProperty } from "@/components/admin/rename-property";
import type { PropertySettings } from "@/lib/types";

export const metadata = { title: "Hotel information" };
export default async function HotelInfo() {
  const s = await getSession();
  if (!s.selectedId) return <SelectPropertyNotice />;
  if (!s.roleFor(s.selectedId)) throw new Error("Forbidden");
  const rename = <Card className="mb-4 p-6"><RenameProperty key={s.selected!.name} pid={s.selectedId} name={s.selected!.name} /></Card>;
  // Reception may only rename the property; the rest of this page is admin-only.
  if (!canAdmin(s, s.selectedId)) return (<><PageHeader title="Hotel name" description={s.selected!.name} />{rename}</>);
  const sb = await createClient();
  const [{ data: settings }, { data: ann }] = await Promise.all([
    sb.from("property_settings").select("*").eq("property_id", s.selectedId).single(),
    sb.from("hotel_announcements").select("*").eq("property_id", s.selectedId).order("created_at", { ascending: false }),
  ]);
  return (
    <>
      <PageHeader title="Hotel information" description={`${s.selected!.name}: details shown to guests on the menu`} />
      {rename}
      <Card className="p-6">{settings && <HotelInfoEditor pid={s.selectedId} settings={settings as PropertySettings} announcements={ann ?? []} />}</Card>
    </>
  );
}
