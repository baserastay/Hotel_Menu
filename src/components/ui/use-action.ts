"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/actions-util";

/** Runs a server action, toasts the result, refreshes server data on success. */
export function useAction() {
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = <T,>(fn: () => Promise<ActionResult<T>>, success?: string) =>
    new Promise<ActionResult<T>>((resolve) => {
      start(async () => {
        try {
          const res = await fn();
          if (res.ok) { if (success || res.message) toast.success(res.message ?? success); router.refresh(); }
          else toast.error(res.error);
          resolve(res);
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Request failed");
          resolve({ ok: false, error: "Request failed" });
        }
      });
    });
  return { pending, run };
}
