import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Property, Role } from "@/lib/types";

export const PROPERTY_COOKIE = "hm_property";

export interface Membership { property_id: string; role: Exclude<Role, "super_admin">; can_manage_qr: boolean }
export interface SessionCtx {
  userId: string;
  email: string;
  fullName: string;
  isSuper: boolean;
  memberships: Membership[];
  properties: Pick<Property, "id" | "name" | "slug" | "city" | "status" | "timezone">[];
  /** null = "All Properties" (super admin only) */
  selectedId: string | null;
  selected: Pick<Property, "id" | "name" | "slug" | "city" | "status" | "timezone"> | null;
  roleFor: (pid: string) => Role | null;
}

/** Loads the signed-in user's identity and permissions. Cached per request. */
export const getSession = cache(async (): Promise<SessionCtx> => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (!profile || profile.status !== "active") {
    await supabase.auth.signOut();
    redirect("/login?error=suspended");
  }
  const { data: members } = await supabase
    .from("property_members").select("property_id, role, can_manage_qr").eq("user_id", user.id);
  // RLS returns only properties the user may see as staff (plus public active ones),
  // so for non-super users we filter strictly by membership.
  const { data: props } = await supabase
    .from("properties").select("id, name, slug, city, status, timezone").neq("status", "archived").order("name");

  const memberships = (members ?? []) as Membership[];
  const isSuper = !!profile.is_super_admin;
  const properties = (props ?? []).filter((p) => isSuper || memberships.some((m) => m.property_id === p.id));

  const cookieStore = await cookies();
  const wanted = cookieStore.get(PROPERTY_COOKIE)?.value;
  let selected = properties.find((p) => p.id === wanted) ?? null;
  if (!isSuper && !selected) selected = properties[0] ?? null;

  return {
    userId: user.id,
    email: user.email ?? profile.email,
    fullName: profile.full_name || profile.email,
    isSuper,
    memberships,
    properties,
    selectedId: selected?.id ?? null,
    selected,
    roleFor: (pid) => (isSuper ? "super_admin" : memberships.find((m) => m.property_id === pid)?.role ?? null),
  };
});

export async function requireSuper() {
  const s = await getSession();
  if (!s.isSuper) throw new Error("Forbidden: Super Admin only");
  return s;
}

/** Throws unless the user holds one of `roles` on the property. Super admin always passes. */
export async function requirePropertyRole(pid: string, roles: Role[] = ["super_admin", "property_admin", "reception"]) {
  const s = await getSession();
  const r = s.roleFor(pid);
  if (!r || !roles.includes(r)) throw new Error("Forbidden: you do not have access to this property");
  return s;
}

export function canAdmin(s: SessionCtx, pid: string) {
  const r = s.roleFor(pid);
  return r === "super_admin" || r === "property_admin";
}
export function canViewQr(s: SessionCtx, pid: string) {
  return s.isSuper || s.memberships.some((m) => m.property_id === pid && m.role === "property_admin" && m.can_manage_qr);
}
