"use client";
import { cn } from "@/lib/utils";
import type { Availability } from "@/lib/types";

/** Big, thumb-friendly GREEN / RED segmented switch. Grey = not updated. */
export function AvailabilityToggle({ value, onChange, disabled }: { value: Availability; onChange: (v: "available" | "unavailable") => void; disabled?: boolean }) {
  return (
    <div className={cn("inline-flex rounded-full border p-0.5", value === null ? "border-slate-300 bg-slate-100" : "border-line bg-white")} role="radiogroup">
      <button type="button" role="radio" aria-checked={value === "available"} disabled={disabled} onClick={() => onChange("available")}
        className={cn("rounded-full px-3 py-1.5 text-xs font-bold transition sm:px-4",
          value === "available" ? "bg-green-600 text-white shadow" : "text-slate-500 hover:text-green-700")}>
        Available
      </button>
      <button type="button" role="radio" aria-checked={value === "unavailable"} disabled={disabled} onClick={() => onChange("unavailable")}
        className={cn("rounded-full px-3 py-1.5 text-xs font-bold transition sm:px-4",
          value === "unavailable" ? "bg-red-600 text-white shadow" : "text-slate-500 hover:text-red-700")}>
        Unavailable
      </button>
    </div>
  );
}
