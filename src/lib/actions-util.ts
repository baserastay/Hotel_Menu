import { z } from "zod";

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

export function fail(e: unknown): { ok: false; error: string } {
  if (e instanceof z.ZodError) return { ok: false, error: e.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ") };
  if (e && typeof e === "object" && "message" in e) {
    const msg = String((e as { message: string }).message);
    if (/row-level security|42501|permission denied/i.test(msg)) return { ok: false, error: "You do not have permission to do that." };
    if (/duplicate key/i.test(msg)) return { ok: false, error: "A record with the same unique value already exists." };
    return { ok: false, error: msg };
  }
  return { ok: false, error: "Something went wrong" };
}

/** Supabase returns {error}; turn it into an exception. */
export function check<T extends { error: { message: string } | null }>(res: T): T {
  if (res.error) throw res.error;
  return res;
}
