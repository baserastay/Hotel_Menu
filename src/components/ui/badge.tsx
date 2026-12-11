import { cn } from "@/lib/utils";
import type { Availability } from "@/lib/types";

export function Badge({ className, tone = "neutral", ...p }: React.HTMLAttributes<HTMLSpanElement> & { tone?: "neutral" | "green" | "red" | "gold" | "blue" }) {
  const tones = {
    neutral: "bg-slate-100 text-slate-600 ring-slate-200",
    green: "bg-green-50 text-green-700 ring-green-200",
    red: "bg-red-50 text-red-700 ring-red-200",
    gold: "bg-amber-50 text-amber-800 ring-amber-200",
    blue: "bg-blue-50 text-blue-700 ring-blue-200",
  };
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset whitespace-nowrap", tones[tone], className)} {...p} />;
}

export function AvailabilityBadge({ status, className }: { status: Availability; className?: string }) {
  const map = {
    available: { tone: "green" as const, label: "Available today", dot: "bg-green-500" },
    unavailable: { tone: "red" as const, label: "Not available today", dot: "bg-red-500" },
    none: { tone: "neutral" as const, label: "Availability not updated", dot: "bg-slate-400" },
  };
  const m = map[status ?? "none"];
  return (
    <Badge tone={m.tone} className={cn("uppercase tracking-wide", className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", m.dot, status === "available" && "animate-pulse")} />
      {m.label}
    </Badge>
  );
}

export function VegMark({ veg }: { veg: boolean }) {
  return (
    <span title={veg ? "Vegetarian" : "Non-vegetarian"} className={cn("inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-white", veg ? "border-green-600" : "border-red-700")}>
      <span className={cn("h-2 w-2 rounded-full", veg ? "bg-green-600" : "bg-red-700")} />
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone = status === "active" || status === "published" ? "green" : status === "draft" ? "gold" : status === "archived" ? "neutral" : "red";
  return <Badge tone={tone} className="capitalize">{status}</Badge>;
}
