"use server";
import { cookies } from "next/headers";
import { PROPERTY_COOKIE, getSession } from "@/lib/auth";

/** Property switcher. Non-super users may only select properties they belong to. */
export async function selectProperty(pid: string | null) {
  const s = await getSession();
  const store = await cookies();
  if (!pid) {
    if (s.isSuper) store.delete(PROPERTY_COOKIE);
    return;
  }
  if (!s.properties.some((p) => p.id === pid)) throw new Error("Forbidden");
  store.set(PROPERTY_COOKIE, pid, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}
