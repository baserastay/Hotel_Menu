"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Modal } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { useAction } from "@/components/ui/use-action";
import { deleteProperty, setPropertyStatus } from "@/app/admin/_actions/properties";
import { selectProperty } from "@/app/admin/_actions/context";

export function PropertyRowActions({ id, slug, status }: { id: string; slug: string; status: string }) {
  const { run, pending } = useAction();
  const router = useRouter();
  const [delOpen, setDelOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button size="sm" variant="outline" onClick={async () => { await selectProperty(id); router.push("/admin"); router.refresh(); }}>Manage</Button>
      <Link href={`/admin/properties/${id}`} className="inline-flex h-8 items-center rounded-lg border border-line bg-white px-3 text-xs font-medium hover:bg-sand">Edit</Link>
      {status === "active" && (
        <ConfirmButton title="Deactivate property?" message="Guests will see a 'temporarily unavailable' message instead of the menu. Data is kept." confirmLabel="Deactivate" onConfirm={() => run(() => setPropertyStatus(id, "inactive"))}>Deactivate</ConfirmButton>
      )}
      {status === "inactive" && <Button size="sm" variant="success" loading={pending} onClick={() => run(() => setPropertyStatus(id, "active"))}>Activate</Button>}
      {status !== "archived" ? (
        <ConfirmButton title="Archive property?" message="The property is hidden from the switcher and the guest menu is disabled. You can restore it later." confirmLabel="Archive" onConfirm={() => run(() => setPropertyStatus(id, "archived"))}>Archive</ConfirmButton>
      ) : (
        <>
          <Button size="sm" variant="outline" onClick={() => run(() => setPropertyStatus(id, "inactive"))}>Restore</Button>
          <Button size="sm" variant="danger" onClick={() => setDelOpen(true)}>Delete</Button>
          <Modal open={delOpen} onClose={() => setDelOpen(false)} title="Permanently delete property">
            <p className="text-sm text-muted">This permanently deletes the property and all its menus, availability history, breakfast menus and QR codes. Type <b>{slug}</b> to confirm.</p>
            <Input className="mt-4" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDelOpen(false)}>Cancel</Button>
              <Button variant="danger" disabled={confirm !== slug} loading={pending} onClick={async () => { const r = await run(() => deleteProperty(id, confirm)); if (r.ok) setDelOpen(false); }}>Delete forever</Button>
            </div>
          </Modal>
        </>
      )}
    </div>
  );
}
