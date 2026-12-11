"use client";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Download, Eye, FileText, Palette, Pencil, QrCode } from "lucide-react";
import { QrTemplates } from "./templates";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { StatusBadge } from "@/components/ui/badge";
import { ConfirmButton, Modal } from "@/components/ui/dialog";
import { useAction } from "@/components/ui/use-action";
import { createQr, deleteQr, setQrStatus, updateQr } from "@/app/admin/_actions/qr";
import { fmtDateTime } from "@/lib/utils";
import type { QrCode as Qr } from "@/lib/types";

export function QrManager({ canEdit, takenIds, properties, rows, total, page, pageSize, scanCount, filters, base }: {
  canEdit: boolean; takenIds: string[]; properties: { id: string; name: string; slug: string; city: string }[]; rows: Qr[]; total: number; page: number; pageSize: number;
  scanCount: Record<string, number>; filters: { q: string; status: string; property: string }; base: string;
}) {
  const router = useRouter();
  const path = usePathname();
  const { run, pending } = useAction();
  const [taken, setTaken] = useState<string[]>([]);
  const used = new Set([...takenIds, ...taken]);
  const free = properties.filter((p) => !used.has(p.id));
  const [form, setForm] = useState({ property_id: "", name: "" });
  const pid = free.some((p) => p.id === form.property_id) ? form.property_id : free[0]?.id ?? "";
  const [preview, setPreview] = useState<Qr | null>(null);
  const [edit, setEdit] = useState<Qr | null>(null);
  const [design, setDesign] = useState<Qr | null>(null);
  const names = Object.fromEntries(properties.map((p) => [p.id, p]));
  const nav = (patch: Record<string, string>) => {
    const u = new URLSearchParams({ ...filters, ...patch });
    [...u.keys()].forEach((k) => !u.get(k) && u.delete(k));
    router.push(`${path}?${u}`);
  };

  return (
    <>
      {canEdit && !free.length && (
        <Card className="mb-6 p-5 text-sm text-muted">Every property already has its QR code. Each property gets one QR code for its whole menu.</Card>
      )}
      {canEdit && free.length > 0 && (
        <Card className="mb-6">
          <CardHeader title="Generate a QR code" description="One permanent QR code per property. If it was deleted, generating it again gives the same code, so printed copies work again." />
          <form className="grid gap-4 p-5 sm:grid-cols-3" onSubmit={async (e) => {
            e.preventDefault();
            const r = await run(() => createQr({ property_id: pid, name: form.name }));
            if (r.ok && r.data) {
              setTaken([...taken, pid]);
              setForm({ property_id: "", name: "" });
              setPreview({ id: r.data.id, property_id: pid, name: form.name, code: "", status: "active", created_at: new Date().toISOString() });
            }
          }}>
            <Field label="Property"><Select value={pid} onChange={(e) => setForm({ ...form, property_id: e.target.value })}>{free.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
            <Field label="QR name"><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Main Menu" /></Field>
            <div className="flex items-end"><Button className="w-full" loading={pending} disabled={!pid || !form.name.trim()}><QrCode className="h-4 w-4" /> Generate QR code</Button></div>
          </form>
        </Card>
      )}

      <Card className="mb-4 flex flex-wrap gap-3 p-4">
        <form className="flex-1" onSubmit={(e) => { e.preventDefault(); nav({ q: new FormData(e.currentTarget).get("q") as string, page: "" }); }}>
          <Input name="q" defaultValue={filters.q} placeholder="Search QR name, then press Enter" />
        </form>
        {properties.length > 1 && (
          <Select className="w-auto" value={filters.property} onChange={(e) => nav({ property: e.target.value, page: "" })}>
            <option value="">All properties</option>{properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        )}
        <Select className="w-auto" value={filters.status} onChange={(e) => nav({ status: e.target.value, page: "" })}>
          <option value="">Any status</option><option value="active">Active</option><option value="inactive">Inactive</option>
        </Select>
      </Card>

      <Card className="overflow-hidden">
        {!rows.length ? <EmptyState title="No QR codes found" description={canEdit ? "Generate one above." : undefined} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-sand/40 text-left text-xs uppercase tracking-wide text-muted">
                <tr><th className="px-4 py-3">Property</th><th className="px-4 py-3">QR name</th><th className="px-4 py-3">Scans</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Created</th><th className="px-4 py-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3">{names[r.property_id]?.name}</td>
                    <td className="px-4 py-3 font-medium">{r.name}</td>
                    <td className="px-4 py-3 tabular-nums">{scanCount[r.id] ?? 0}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                    <td className="px-4 py-3 text-xs text-muted">{fmtDateTime(r.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setPreview(r)}><Eye className="h-3.5 w-3.5" /> View</Button>
                        <Button size="sm" onClick={() => setDesign(r)}><Palette className="h-3.5 w-3.5" /> Designs</Button>
                        <a className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-xs hover:bg-sand" href={`/api/qr/${r.id}/png?download`}><Download className="h-3.5 w-3.5" />PNG</a>
                        <a className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-xs hover:bg-sand" href={`/api/qr/${r.id}/pdf`}><FileText className="h-3.5 w-3.5" />PDF</a>
                        {canEdit && <Button size="sm" variant="ghost" onClick={() => setEdit(r)} aria-label="Edit"><Pencil className="h-3.5 w-3.5" /></Button>}
                        {(r.status === "active"
                          ? <ConfirmButton title="Deactivate QR code?" message="Guests scanning it will see a friendly 'no longer active' message. You can reactivate it later." confirmLabel="Deactivate" onConfirm={() => run(() => setQrStatus(r.id, "inactive"))}>Deactivate</ConfirmButton>
                          : <Button size="sm" variant="success" onClick={() => run(() => setQrStatus(r.id, "active"))}>Reactivate</Button>)}
                        {canEdit && <ConfirmButton title="Delete QR code?" message="Printed copies stop working until you generate this property's QR again. Generating again gives the same code, so the same prints start working. Scan history is lost." confirmLabel="Delete" onConfirm={() => run(() => deleteQr(r.id))}>Delete</ConfirmButton>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {total > pageSize && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
            <span className="text-muted">Page {page} of {Math.ceil(total / pageSize)} · {total} QR codes</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => nav({ page: String(page - 1) })}>Previous</Button>
              <Button size="sm" variant="outline" disabled={page * pageSize >= total} onClick={() => nav({ page: String(page + 1) })}>Next</Button>
            </div>
          </div>
        )}
      </Card>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={preview?.name ?? ""}>
        {preview && (
          <div className="text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/qr/${preview.id}/png`} alt="QR code" className="mx-auto aspect-square w-64 rounded-xl border border-line" />
            <p className="mt-3 font-medium">{names[preview.property_id]?.name}</p>
            {preview.code && <p className="mt-1 break-all text-xs text-muted">{base}/q/{preview.code}</p>}
            <p className="mt-1 text-xs text-muted">Opens {base}/menu/{names[preview.property_id]?.slug}</p>
            <div className="mt-4 flex justify-center gap-2">
              <a className="inline-flex h-10 items-center gap-2 rounded-lg bg-charcoal px-4 text-sm text-white" href={`/api/qr/${preview.id}/png?download`}><Download className="h-4 w-4" />PNG</a>
              <a className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-4 text-sm" href={`/api/qr/${preview.id}/pdf`}><FileText className="h-4 w-4" />Print-ready PDF</a>
              <Button variant="outline" onClick={() => { setDesign(preview); setPreview(null); }}><Palette className="h-4 w-4" />Designs</Button>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={!!design} onClose={() => setDesign(null)} title="Designed QR posters" wide>
        {design && <QrTemplates qrId={design.id} name={names[design.property_id]?.name ?? ""} city={names[design.property_id]?.city ?? ""} />}
      </Modal>
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Edit QR details">
        {edit && (
          <form className="space-y-4" onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const r = await run(() => updateQr(edit.id, { name: String(fd.get("name")) }));
            if (r.ok) setEdit(null); else toast.error(r.error);
          }}>
            <Field label="QR name"><Input name="name" defaultValue={edit.name} required /></Field>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button loading={pending}>Save</Button></div>
          </form>
        )}
      </Modal>
    </>
  );
}
