import { notFound } from "next/navigation";
import { requireSuper } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader, PageHeader } from "@/components/ui/card";
import { PropertyForm } from "@/components/admin/property-form";
import { HotelInfoEditor } from "@/components/admin/hotel-info-editor";
import type { Property, PropertySettings } from "@/lib/types";

export default async function EditProperty({ params }: { params: Promise<{ id: string }> }) {
  await requireSuper();
  const { id } = await params;
  const sb = await createClient();
  const [{ data: p }, { data: settings }, { data: ann }] = await Promise.all([
    sb.from("properties").select("*").eq("id", id).maybeSingle(),
    sb.from("property_settings").select("*").eq("property_id", id).maybeSingle(),
    sb.from("hotel_announcements").select("*").eq("property_id", id).order("created_at", { ascending: false }),
  ]);
  if (!p) notFound();
  return (
    <>
      <PageHeader title={p.name} description={`Property settings · /menu/${p.slug}`} />
      <Card className="p-6"><PropertyForm property={p as Property} /></Card>
      {settings && (
        <Card className="mt-6">
          <CardHeader title="Hotel information & announcements" description="Shown on the guest menu" />
          <div className="p-6"><HotelInfoEditor pid={id} settings={settings as PropertySettings} announcements={ann ?? []} /></div>
        </Card>
      )}
    </>
  );
}
