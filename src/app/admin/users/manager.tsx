"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ConfirmButton, Modal } from "@/components/ui/dialog";
import { useAction } from "@/components/ui/use-action";
import { createUser, resetUserPassword, setUserStatus, updateUserAccess } from "@/app/admin/_actions/users";
import { fmtDateTime } from "@/lib/utils";

type U = { id: string; full_name: string; email: string; status: string; last_login_at: string | null; role: string | null; property_id: string | null; can_manage_qr: boolean };
const ROLE = { super_admin: "Super Admin", property_admin: "Property Admin", reception: "Reception" } as Record<string, string>;

export function UserManager({ users, properties, me }: { users: U[]; properties: { id: string; name: string }[]; me: string }) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<U | null>(null);
  const [resetting, setResetting] = useState<U | null>(null);
  const [filter, setFilter] = useState("");
  const { run } = useAction();
  const pname = Object.fromEntries(properties.map((p) => [p.id, p.name]));
  const list = users.filter((u) => !filter || u.property_id === filter || (filter === "super" && u.role === "super_admin"));

  return (
    <>
      <Card className="mb-4 flex flex-wrap items-center gap-3 p-4">
        <Select className="w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All users</option><option value="super">Super Admins</option>
          {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Button className="ml-auto" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Create user</Button>
      </Card>
      <Card className="overflow-hidden">
        {!list.length ? <EmptyState title="No users" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-sand/40 text-left text-xs uppercase tracking-wide text-muted">
                <tr><th className="px-4 py-3">User</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Property</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Last login</th><th className="px-4 py-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3"><p className="font-medium">{u.full_name}{u.id === me && <span className="text-muted"> (you)</span>}</p><p className="text-xs text-muted">{u.email}</p></td>
                    <td className="px-4 py-3"><Badge tone={u.role === "super_admin" ? "gold" : u.role ? "blue" : "neutral"}>{u.role ? ROLE[u.role] : "Unassigned"}</Badge></td>
                    <td className="px-4 py-3">{u.role === "super_admin" ? "All properties" : u.property_id ? pname[u.property_id] ?? "Archived property" : "—"}</td>
                    <td className="px-4 py-3"><StatusBadge status={u.status} /></td>
                    <td className="px-4 py-3 text-xs text-muted">{fmtDateTime(u.last_login_at)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setEditing(u)}>Edit user</Button>
                        <Button size="sm" variant="outline" onClick={() => setResetting(u)}>Reset password</Button>
                        {u.id !== me && (u.status === "active"
                          ? <ConfirmButton title={`Suspend ${u.full_name}?`} message="They will be signed out and unable to sign in until reactivated." confirmLabel="Suspend" onConfirm={() => run(() => setUserStatus(u.id, "suspended"))}>Suspend</ConfirmButton>
                          : <Button size="sm" variant="success" onClick={() => run(() => setUserStatus(u.id, "active"))}>Activate</Button>)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={creating} onClose={() => setCreating(false)} title="Create user"><CreateForm properties={properties} onDone={() => setCreating(false)} /></Modal>
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit user">{editing && <EditForm u={editing} properties={properties} onDone={() => setEditing(null)} />}</Modal>
      <Modal open={!!resetting} onClose={() => setResetting(null)} title={`Reset password · ${resetting?.email}`}>{resetting && <ResetForm u={resetting} onDone={() => setResetting(null)} />}</Modal>
    </>
  );
}

function CreateForm({ properties, onDone }: { properties: { id: string; name: string }[]; onDone: () => void }) {
  const { run, pending } = useAction();
  const { register, handleSubmit, watch } = useForm({ defaultValues: { full_name: "", email: "", password: "", role: "property_admin", property_id: properties[0]?.id ?? "", can_manage_qr: true, invite: false } });
  const role = watch("role"); const invite = watch("invite");
  return (
    <form className="space-y-4" onSubmit={handleSubmit(async (v) => { const r = await run(() => createUser(v)); if (r.ok) onDone(); })}>
      <Field label="Full name"><Input {...register("full_name", { required: true })} /></Field>
      <Field label="Email"><Input type="email" {...register("email", { required: true })} /></Field>
      <Field label="Role"><Select {...register("role")}><option value="property_admin">Property Admin</option><option value="reception">Reception Staff</option><option value="super_admin">Super Admin (full access)</option></Select></Field>
      {role !== "super_admin" && <Field label="Assigned property"><Select {...register("property_id")}>{properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>}
      {role === "property_admin" && <Checkbox label="Can view & download this property's QR codes" {...register("can_manage_qr")} />}
      <Checkbox label="Send an email invitation instead of setting a password" {...register("invite")} />
      {!invite && <Field label="Initial password" hint="At least 8 characters. Share it securely."><Input type="password" autoComplete="new-password" {...register("password")} /></Field>}
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onDone}>Cancel</Button><Button loading={pending}>Create user</Button></div>
    </form>
  );
}

function EditForm({ u, properties, onDone }: { u: U; properties: { id: string; name: string }[]; onDone: () => void }) {
  const { run, pending } = useAction();
  const { register, handleSubmit, watch } = useForm({ defaultValues: { full_name: u.full_name, email: u.email, role: (u.role ?? "reception") as "super_admin" | "property_admin" | "reception", property_id: u.property_id ?? properties[0]?.id ?? "", can_manage_qr: u.can_manage_qr } });
  const role = watch("role");
  return (
    <form className="space-y-4" onSubmit={handleSubmit(async (v) => { const r = await run(() => updateUserAccess(u.id, { ...v, property_id: v.role === "super_admin" ? null : v.property_id })); if (r.ok) onDone(); })}>
      <Field label="Full name"><Input {...register("full_name")} /></Field>
      <Field label="Login email" hint="Changes the email this user signs in with. Use Reset password to change the password."><Input type="email" {...register("email", { required: true })} /></Field>
      <Field label="Role"><Select {...register("role")}><option value="property_admin">Property Admin</option><option value="reception">Reception Staff</option><option value="super_admin">Super Admin</option></Select></Field>
      {role !== "super_admin" && <Field label="Assigned property"><Select {...register("property_id")}>{properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>}
      {role === "property_admin" && <Checkbox label="Can view & download QR codes" {...register("can_manage_qr")} />}
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onDone}>Cancel</Button><Button loading={pending}>Save</Button></div>
    </form>
  );
}

function ResetForm({ u, onDone }: { u: U; onDone: () => void }) {
  const { run, pending } = useAction();
  const [pw, setPw] = useState("");
  return (
    <div className="space-y-4">
      <Field label="Set a new password"><Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" loading={pending} onClick={async () => { const r = await run(() => resetUserPassword(u.id, null)); if (r.ok) onDone(); }}>Email a reset link instead</Button>
        <Button disabled={pw.length < 8} loading={pending} onClick={async () => { const r = await run(() => resetUserPassword(u.id, pw)); if (r.ok) onDone(); }}>Set password</Button>
      </div>
    </div>
  );
}
