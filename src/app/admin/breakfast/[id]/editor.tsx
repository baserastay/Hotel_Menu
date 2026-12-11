"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { StatusBadge, VegMark } from "@/components/ui/badge";
import { ConfirmButton, Modal } from "@/components/ui/dialog";
import { ImageUpload } from "@/components/ui/image-upload";
import { useAction } from "@/components/ui/use-action";
import { AvailabilityToggle } from "@/components/ui/availability-toggle";
import {
  deleteBreakfastItem, deleteBreakfastMenu, saveBreakfastItem, setBreakfastItemAvailability, setBreakfastStatus, updateBreakfastMenu,
} from "@/app/admin/_actions/breakfast";
import { inr } from "@/lib/utils";
import type { BreakfastItem, BreakfastMenu } from "@/lib/types";

export function BreakfastEditor({ menu, items }: { menu: BreakfastMenu; items: BreakfastItem[] }) {
  const pid = menu.property_id;
  const router = useRouter();
  const { run, pending } = useAction();
  const [editing, setEditing] = useState<BreakfastItem | "new" | null>(null);
  const { register, handleSubmit } = useForm({
    defaultValues: { menu_date: menu.menu_date, title: menu.title, start_time: menu.start_time.slice(0, 5), end_time: menu.end_time.slice(0, 5), notes: menu.notes ?? "" },
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <Card>
        <CardHeader title="Items" description={`${items.length} item(s)`} action={<Button size="sm" onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add item</Button>} />
        <ul className="divide-y divide-line">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.image_url && <img src={i.image_url} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-medium"><VegMark veg={i.is_veg} />{i.name}</p>
                <p className="text-xs text-muted">{i.price != null ? inr(i.price) : "Complimentary"}{i.description ? ` · ${i.description}` : ""}</p>
              </div>
              <AvailabilityToggle value={i.availability} onChange={(a) => run(() => setBreakfastItemAvailability(pid, i.id, a))} />
              <Button size="icon" variant="ghost" onClick={() => setEditing(i)} aria-label="Edit"><Pencil className="h-4 w-4" /></Button>
              <ConfirmButton buttonVariant="ghost" title={`Remove ${i.name}?`} message="Removes this item from this date's breakfast menu." confirmLabel="Remove" onConfirm={() => run(() => deleteBreakfastItem(pid, i.id))}>✕</ConfirmButton>
            </li>
          ))}
          {!items.length && <li className="px-5 py-10 text-center text-sm text-muted">Add breakfast items, then publish.</li>}
        </ul>
      </Card>

      <div className="space-y-6">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between"><p className="font-semibold">Status</p><StatusBadge status={menu.status} /></div>
          {menu.status === "draft" ? (
            <Button className="w-full" variant="success" loading={pending} onClick={() => run(() => setBreakfastStatus(pid, menu.id, "published"))}>Publish breakfast menu</Button>
          ) : (
            <Button className="w-full" variant="outline" loading={pending} onClick={() => run(() => setBreakfastStatus(pid, menu.id, "draft"))}>Unpublish (back to draft)</Button>
          )}
          <p className="mt-2 text-xs text-muted">Guests only see published menus, and only on the menu&rsquo;s own date.</p>
        </Card>
        <Card className="p-5">
          <form className="space-y-3" onSubmit={handleSubmit((v) => run(() => updateBreakfastMenu(pid, menu.id, v)))}>
            <Field label="Date"><Input type="date" {...register("menu_date")} /></Field>
            <Field label="Title"><Input {...register("title")} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start"><Input type="time" {...register("start_time")} /></Field>
              <Field label="End"><Input type="time" {...register("end_time")} /></Field>
            </div>
            <Field label="Note for guests"><Textarea rows={2} {...register("notes")} /></Field>
            <Button variant="outline" className="w-full" loading={pending}>Save details</Button>
          </form>
        </Card>
        <ConfirmButton title="Delete this breakfast menu?" message="This deletes the menu and its items for this date." confirmLabel="Delete" onConfirm={async () => { const r = await deleteBreakfastMenu(pid, menu.id); if (r.ok) { toast.success(r.message); router.push("/admin/breakfast"); } else toast.error(r.error); }}>Delete menu</ConfirmButton>
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "Add breakfast item" : "Edit breakfast item"}>
        {editing && <ItemForm pid={pid} menuId={menu.id} item={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}

function ItemForm({ pid, menuId, item, onDone }: { pid: string; menuId: string; item: BreakfastItem | null; onDone: () => void }) {
  const router = useRouter();
  const { register, handleSubmit, control, formState: { isSubmitting } } = useForm({
    defaultValues: { name: item?.name ?? "", description: item?.description ?? "", price: item?.price ?? "", image_url: item?.image_url ?? null, is_veg: item?.is_veg ?? true, display_order: item?.display_order ?? 0 },
  });
  return (
    <form className="space-y-4" onSubmit={handleSubmit(async (v) => {
      const r = await saveBreakfastItem(pid, menuId, item?.id ?? null, v);
      if (!r.ok) return toast.error(r.error);
      toast.success(r.message); router.refresh(); onDone();
    })}>
      <Controller control={control} name="image_url" render={({ field }) => <ImageUpload propertyId={pid} folder="breakfast" value={field.value} onChange={field.onChange} aspect="aspect-[16/9]" />} />
      <Field label="Name"><Input {...register("name", { required: true })} /></Field>
      <Field label="Description"><Input {...register("description")} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Price (blank = complimentary)"><Input type="number" min="0" step="0.01" {...register("price")} /></Field>
        <Field label="Order"><Input type="number" {...register("display_order")} /></Field>
      </div>
      <Checkbox label="Vegetarian" {...register("is_veg")} />
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onDone}>Cancel</Button><Button loading={isSubmitting}>Save</Button></div>
    </form>
  );
}
