"use client";
import { useState } from "react";

const SKIP = new Set(["updated_at", "created_at", "id", "property_id", "updated_by"]);

/** Shows only fields that actually changed. */
export function LogDetails({ oldV, newV }: { oldV: Record<string, unknown> | null; newV: Record<string, unknown> | null }) {
  const [open, setOpen] = useState(false);
  const keys = [...new Set([...Object.keys(oldV ?? {}), ...Object.keys(newV ?? {})])].filter(
    (k) => !SKIP.has(k) && JSON.stringify(oldV?.[k]) !== JSON.stringify(newV?.[k]));
  if (!keys.length) return <span className="text-xs text-muted">—</span>;
  const show = (v: unknown) => (v === null || v === undefined ? "∅" : typeof v === "object" ? JSON.stringify(v) : String(v));
  return (
    <div className="text-xs">
      <button className="text-gold-dark hover:underline" onClick={() => setOpen(!open)}>{open ? "Hide" : `${keys.length} field(s)`}</button>
      {open && (
        <ul className="mt-1 space-y-0.5">
          {keys.map((k) => (
            <li key={k} className="max-w-md break-words"><b>{k}</b>: {oldV && <span className="text-red-700 line-through">{show(oldV[k])}</span>} {newV && <span className="text-green-700">{show(newV[k])}</span>}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
