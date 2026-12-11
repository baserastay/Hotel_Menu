import { requireSuper } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui/card";
import { SettingsForm } from "./form";

export const metadata = { title: "Settings" };
export default async function Settings() {
  await requireSuper();
  const sb = await createClient();
  const { data } = await sb.from("app_settings").select("*").single();
  return (
    <>
      <PageHeader title="Global settings" description="Applies to the whole platform. Only the Super Admin can change these." />
      <Card className="max-w-xl p-6"><SettingsForm initial={data} /></Card>
    </>
  );
}
