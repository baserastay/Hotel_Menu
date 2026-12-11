import { requireSuper } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui/card";
import { PropertyForm } from "@/components/admin/property-form";

export const metadata = { title: "Add property" };
export default async function NewProperty() {
  await requireSuper();
  return (
    <>
      <PageHeader title="Add new property" description="Creates an independent menu, inventory, breakfast, QR and staff space." />
      <Card className="p-6"><PropertyForm /></Card>
    </>
  );
}
