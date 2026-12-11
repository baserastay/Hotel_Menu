"use client";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { VegMark } from "@/components/ui/badge";
import { AvailabilityToggle } from "@/components/ui/availability-toggle";
import { Button } from "@/components/ui/button";
import { bulkBreakfastAvailability, setBreakfastItemAvailability } from "@/app/admin/_actions/breakfast";
import { useOptimistic, useTransition } from "react";
import type { BreakfastItem } from "@/lib/types";

/** Availability toggles for a breakfast menu. Reception staff can use this. */
export function BreakfastItemsAvailability({ pid, menuId, items }: { pid: string; menuId: string; items: BreakfastItem[] }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [opt, setOpt] = useOptimistic(items, (cur, u: { id: string; a: BreakfastItem["availability"] }) => cur.map((i) => (i.id === u.id ? { ...i, availability: u.a } : i)));
  if (!items.length) return <p className="px-5 py-6 text-sm text-muted">No items on this menu yet.</p>;
  return (
    <>
      <div className="flex flex-wrap gap-2 px-5 pt-4">
        <Button size="sm" variant="outline" onClick={async () => { const r = await bulkBreakfastAvailability(pid, menuId, "available"); if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error); }}><span className="text-green-700">● All available</span></Button>
        <Button size="sm" variant="outline" onClick={async () => { const r = await bulkBreakfastAvailability(pid, menuId, null); if (r.ok) { toast.success("Reset"); router.refresh(); } else toast.error(r.error); }}>Reset</Button>
      </div>
      <ul className="mt-2 divide-y divide-line">
        {opt.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <VegMark veg={i.is_veg} />
            <span className="flex-1 font-medium">{i.name}</span>
            <AvailabilityToggle value={i.availability} onChange={(a) => start(async () => {
              setOpt({ id: i.id, a });
              const r = await setBreakfastItemAvailability(pid, i.id, a);
              if (!r.ok) toast.error(r.error);
              router.refresh();
            })} />
          </li>
        ))}
      </ul>
    </>
  );
}
