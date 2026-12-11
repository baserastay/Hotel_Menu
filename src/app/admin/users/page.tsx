import { requireSuper } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/card";
import { UserManager } from "./manager";

export const metadata = { title: "Users" };
export default async function UsersPage() {
  const s = await requireSuper();
  const sb = await createClient();
  const [{ data: profiles }, { data: members }] = await Promise.all([
    sb.from("profiles").select("*").order("created_at"),
    sb.from("property_members").select("user_id, property_id, role, can_manage_qr"),
  ]);
  const users = (profiles ?? []).map((p) => {
    const m = (members ?? []).find((x) => x.user_id === p.id);
    return { ...p, role: p.is_super_admin ? "super_admin" : m?.role ?? null, property_id: m?.property_id ?? null, can_manage_qr: m?.can_manage_qr ?? true };
  });
  return (
    <>
      <PageHeader title="User management" description="Create property admins and reception staff, and assign each one to a property." />
      <UserManager users={users} properties={s.properties.map((p) => ({ id: p.id, name: p.name }))} me={s.userId} />
    </>
  );
}
