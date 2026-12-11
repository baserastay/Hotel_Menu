"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Input } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { ConfirmButton } from "@/components/ui/dialog";
import { useAction } from "@/components/ui/use-action";
import { deleteCategory, saveCategory } from "@/app/admin/_actions/menu";
import type { Category } from "@/lib/types";

export function CategoryManager({ pid, categories, counts }: { pid: string; categories: Category[]; counts: Record<string, number> }) {
  const { run, pending } = useAction();
  const [name, setName] = useState("");
  return (
    <Card>
      <form className="flex flex-wrap gap-2 border-b border-line p-5" onSubmit={async (e) => {
        e.preventDefault();
        const r = await run(() => saveCategory(pid, null, { name, display_order: (categories.at(-1)?.display_order ?? 0) + 1, is_active: true }));
        if (r.ok) setName("");
      }}>
        <Input className="max-w-xs" placeholder="New category name" value={name} onChange={(e) => setName(e.target.value)} />
        <Button disabled={!name.trim()} loading={pending}>Add category</Button>
      </form>
      <ul className="divide-y divide-line">
        {categories.map((c) => <Row key={c.id} pid={pid} c={c} count={counts[c.id] ?? 0} />)}
      </ul>
    </Card>
  );
}

function Row({ pid, c, count }: { pid: string; c: Category; count: number }) {
  const { run, pending } = useAction();
  const [v, setV] = useState({ name: c.name, display_order: c.display_order, is_active: c.is_active });
  const dirty = v.name !== c.name || v.display_order !== c.display_order || v.is_active !== c.is_active;
  return (
    <li className="flex flex-wrap items-center gap-3 px-5 py-3">
      <Input type="number" className="w-20" value={v.display_order} onChange={(e) => setV({ ...v, display_order: Number(e.target.value) })} aria-label="Order" />
      <Input className="max-w-xs flex-1" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-label="Name" />
      <Checkbox label="Visible" checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} />
      <Badge>{count} items</Badge>
      <div className="ml-auto flex gap-2">
        {dirty && <Button size="sm" loading={pending} onClick={() => run(() => saveCategory(pid, c.id, v), "Category saved")}>Save</Button>}
        <ConfirmButton title="Delete category?" message={count ? `This category still has ${count} item(s). Move or delete them first.` : "This removes the category from the menu."} confirmLabel="Delete" onConfirm={() => run(() => deleteCategory(pid, c.id))}>Delete</ConfirmButton>
      </div>
    </li>
  );
}
