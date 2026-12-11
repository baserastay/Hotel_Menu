"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { useAction } from "@/components/ui/use-action";
import { renameProperty } from "@/app/admin/_actions/properties";

export function RenameProperty({ pid, name }: { pid: string; name: string }) {
  const [value, setValue] = useState(name);
  const { run, pending } = useAction();
  const trimmed = value.trim();
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); run(() => renameProperty(pid, trimmed)); }}>
      <Field label="Property name" className="min-w-64 flex-1"><Input value={value} maxLength={120} onChange={(e) => setValue(e.target.value)} /></Field>
      <Button loading={pending} disabled={!trimmed || trimmed === name}>Save name</Button>
    </form>
  );
}
