"use client";
import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Search, Star, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { AvailabilityBadge, Badge, VegMark } from "@/components/ui/badge";
import { ConfirmButton, Modal } from "@/components/ui/dialog";
import { ImageUpload } from "@/components/ui/image-upload";
import { useAction } from "@/components/ui/use-action";
import { deleteFoodItem, saveFoodItem } from "@/app/admin/_actions/menu";
import { foodItemSchema, type FoodItemInput } from "@/lib/schemas";
import { inr } from "@/lib/utils";
import type { Availability, Category, FoodItem } from "@/lib/types";

export function MenuManager({ pid, categories, items, availability, editable }: {
  pid: string; categories: Category[]; items: FoodItem[]; availability: Record<string, string>; editable: boolean;
}) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [veg, setVeg] = useState("");
  const [editing, setEditing] = useState<FoodItem | "new" | null>(null);
  const { run } = useAction();

  const filtered = useMemo(() => items.filter((i) =>
    (!q || i.name.toLowerCase().includes(q.toLowerCase())) && (!cat || i.category_id === cat) &&
    (!veg || (veg === "veg" ? i.is_veg : !i.is_veg))), [items, q, cat, veg]);

  return (
    <>
      <Card className="mb-4 flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
          <Input className="pl-9" placeholder="Search items" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select className="w-auto" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select className="w-auto" value={veg} onChange={(e) => setVeg(e.target.value)}>
          <option value="">Veg &amp; non-veg</option><option value="veg">Veg only</option><option value="nonveg">Non-veg only</option>
        </Select>
        {editable && <Button onClick={() => setEditing("new")} disabled={!categories.length}><Plus className="h-4 w-4" /> Add item</Button>}
      </Card>

      {!filtered.length ? (
        <Card><EmptyState title={items.length ? "No items match your filters" : "No food items yet"} description={categories.length ? undefined : "Create a category first."} /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((i) => (
            <Card key={i.id} className={`flex gap-3 p-3 ${i.is_active ? "" : "opacity-60"}`}>
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.image_url ? <img src={i.image_url} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center font-serif text-2xl text-gold/60">{i.name[0]}</div>}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-2">
                  <VegMark veg={i.is_veg} />
                  <p className="truncate font-medium leading-tight">{i.name}</p>
                </div>
                <p className="mt-0.5 text-xs text-muted">{categories.find((c) => c.id === i.category_id)?.name} · {inr(i.price)}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  <AvailabilityBadge status={(availability[i.id] as Availability) ?? null} />
                  {!i.is_active && <Badge>Hidden</Badge>}
                  {i.is_featured && <Badge tone="gold"><Star className="h-3 w-3" />Featured</Badge>}
                  {i.is_special && <Badge tone="blue"><Sparkles className="h-3 w-3" />Today&rsquo;s special</Badge>}
                </div>
                {editable && (
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setEditing(i)}><Pencil className="h-3 w-3" /> Edit</Button>
                    <ConfirmButton title={`Delete ${i.name}?`} message="The item is removed from the menu. Availability history is kept for reports." confirmLabel="Delete" onConfirm={() => run(() => deleteFoodItem(pid, i.id))}>Delete</ConfirmButton>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "Add food item" : "Edit food item"} wide>
        {editing && <ItemForm pid={pid} categories={categories} item={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </>
  );
}

function ItemForm({ pid, categories, item, onDone }: { pid: string; categories: Category[]; item: FoodItem | null; onDone: () => void }) {
  const router = useRouter();
  const { register, handleSubmit, control, formState: { errors, isSubmitting } } = useForm<FoodItemInput>({
    resolver: zodResolver(foodItemSchema),
    defaultValues: item ?? { name: "", price: 0, category_id: categories[0]?.id, is_veg: true, is_featured: false, is_special: false, display_order: 0, is_active: true },
  });
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit(async (v) => {
      const r = await saveFoodItem(pid, item?.id ?? null, v);
      if (!r.ok) return toast.error(r.error);
      toast.success(r.message); router.refresh(); onDone();
    })}>
      <div className="sm:col-span-2">
        <Controller control={control} name="image_url" render={({ field }) => (
          <ImageUpload propertyId={pid} folder="food" value={field.value ?? null} onChange={field.onChange} aspect="aspect-[16/9]" />
        )} />
      </div>
      <Field label="Name" error={errors.name?.message}><Input {...register("name")} /></Field>
      <Field label="Price (₹)" error={errors.price?.message}><Input type="number" step="0.01" min="0" {...register("price")} /></Field>
      <Field label="Category" error={errors.category_id?.message}>
        <Select {...register("category_id")}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
      </Field>
      <Field label="Display order"><Input type="number" {...register("display_order")} /></Field>
      <Field label="Short description" className="sm:col-span-2"><Textarea rows={2} {...register("description")} /></Field>
      <div className="flex flex-wrap gap-x-6 gap-y-2 sm:col-span-2">
        <Checkbox label="Vegetarian" {...register("is_veg")} />
        <Checkbox label="Featured" {...register("is_featured")} />
        <Checkbox label="Today's special" {...register("is_special")} />
        <Checkbox label="Active (shown to guests)" {...register("is_active")} />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
        <Button loading={isSubmitting}>{item ? "Save" : "Add item"}</Button>
      </div>
    </form>
  );
}
