"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Subscribes to this property's availability / breakfast / menu changes and re-renders
 * the server page when anything changes. Falls back to polling every 60s and refreshes
 * when the guest returns to the tab, so the menu is never stale.
 */
export function LiveRefresh({ propertyId }: { propertyId: string }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => router.refresh(), 400); // debounce bulk updates
    };
    const sb = createClient();
    const filter = `property_id=eq.${propertyId}`;
    const ch = sb.channel(`menu-${propertyId}`);
    for (const table of ["daily_food_availability", "breakfast_menu_items", "breakfast_menus", "food_items", "hotel_announcements"]) {
      ch.on("postgres_changes", { event: "*", schema: "public", table, filter }, refresh);
    }
    ch.subscribe();
    const poll = setInterval(() => document.visibilityState === "visible" && router.refresh(), 60_000);
    const onVis = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => { sb.removeChannel(ch); clearInterval(poll); document.removeEventListener("visibilitychange", onVis); };
  }, [propertyId, router]);
  return null;
}
