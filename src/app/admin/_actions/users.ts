"use server";
import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { requireSuper } from "@/lib/auth";
import { fail, check, type ActionResult } from "@/lib/actions-util";
import { userSchema, uuid } from "@/lib/schemas";
import { siteUrl } from "@/lib/utils";

/**
 * User management uses the service-role key for Supabase Auth admin APIs only.
 * Every action first verifies (with the caller's own session) that they are Super Admin.
 */
export async function createUser(input: unknown): Promise<ActionResult> {
  try {
    await requireSuper();
    const d = userSchema.parse(input);
    if (d.role !== "super_admin" && !d.property_id) throw new Error("Select a property for this role");
    if (!d.invite && !d.password) throw new Error("Set a password or choose to send an invitation");
    const admin = createAdminClient();

    const created = d.invite
      ? await admin.auth.admin.inviteUserByEmail(d.email, { data: { full_name: d.full_name }, redirectTo: `${siteUrl()}/auth/callback?next=/account/password` })
      : await admin.auth.admin.createUser({ email: d.email, password: d.password!, email_confirm: true, user_metadata: { full_name: d.full_name } });
    if (created.error) throw created.error;
    const uid = created.data.user!.id;

    check(await admin.from("profiles").upsert({ id: uid, email: d.email, full_name: d.full_name, is_super_admin: d.role === "super_admin" }));
    if (d.role !== "super_admin") {
      // insert through the caller's session so the audit log records who assigned it
      const sb = await createClient();
      check(await sb.from("property_members").insert({ user_id: uid, property_id: d.property_id, role: d.role, can_manage_qr: d.can_manage_qr }));
    }
    revalidatePath("/admin/users");
    return { ok: true, message: d.invite ? "Invitation sent" : "User created" };
  } catch (e) { return fail(e); }
}

export async function updateUserAccess(userId: string, input: { full_name: string; email?: string; role: "super_admin" | "property_admin" | "reception"; property_id: string | null; can_manage_qr: boolean }): Promise<ActionResult> {
  try {
    const s = await requireSuper();
    const id = uuid.parse(userId);
    if (id === s.userId && input.role !== "super_admin") throw new Error("You cannot remove your own Super Admin role");
    if (input.role !== "super_admin" && !input.property_id) throw new Error("Select a property");
    const admin = createAdminClient();
    const email = input.email?.trim().toLowerCase();
    if (email) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address");
      const { data: cur } = await admin.auth.admin.getUserById(id);
      if (cur.user?.email !== email) {
        const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("email", email).neq("id", id);
        if (count) throw new Error("Another user already uses this email");
        // login email changes immediately (no confirmation mail)
        const r = await admin.auth.admin.updateUserById(id, { email, email_confirm: true });
        if (r.error) throw r.error;
        check(await admin.from("profiles").update({ email }).eq("id", id));
      }
    }
    check(await admin.from("profiles").update({ full_name: input.full_name.trim(), is_super_admin: input.role === "super_admin" }).eq("id", id));
    const sb = await createClient();
    check(await sb.from("property_members").delete().eq("user_id", id));
    if (input.role !== "super_admin") {
      check(await sb.from("property_members").insert({ user_id: id, property_id: uuid.parse(input.property_id), role: input.role, can_manage_qr: input.can_manage_qr }));
    }
    revalidatePath("/admin/users");
    return { ok: true, message: "Access updated" };
  } catch (e) { return fail(e); }
}

export async function setUserStatus(userId: string, status: "active" | "suspended"): Promise<ActionResult> {
  try {
    const s = await requireSuper();
    const id = uuid.parse(userId);
    if (id === s.userId) throw new Error("You cannot suspend yourself");
    const admin = createAdminClient();
    check(await admin.from("profiles").update({ status }).eq("id", id));
    // also block sign-in at the Auth layer
    const r = await admin.auth.admin.updateUserById(id, { ban_duration: status === "suspended" ? "876000h" : "none" });
    if (r.error) throw r.error;
    revalidatePath("/admin/users");
    return { ok: true, message: status === "suspended" ? "User suspended" : "User reactivated" };
  } catch (e) { return fail(e); }
}

export async function resetUserPassword(userId: string, newPassword: string | null): Promise<ActionResult> {
  try {
    await requireSuper();
    const id = uuid.parse(userId);
    const admin = createAdminClient();
    if (newPassword) {
      if (newPassword.length < 8) throw new Error("Password must be at least 8 characters");
      const r = await admin.auth.admin.updateUserById(id, { password: newPassword });
      if (r.error) throw r.error;
      return { ok: true, message: "Password updated" };
    }
    const { data: u } = await admin.auth.admin.getUserById(id);
    const r = await admin.auth.resetPasswordForEmail(u.user!.email!, { redirectTo: `${siteUrl()}/auth/callback?next=/account/password` });
    if (r.error) throw r.error;
    return { ok: true, message: "Password reset email sent" };
  } catch (e) { return fail(e); }
}

export async function updateAppSettings(input: { app_name: string; default_timezone: string; support_email: string | null }): Promise<ActionResult> {
  try {
    await requireSuper();
    if (!input.app_name.trim()) throw new Error("App name is required");
    const sb = await createClient();
    check(await sb.from("app_settings").update({ app_name: input.app_name.trim(), default_timezone: input.default_timezone, support_email: input.support_email || null, updated_at: new Date().toISOString() }).eq("id", true));
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Settings saved" };
  } catch (e) { return fail(e); }
}
