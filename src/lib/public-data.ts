import "server-only";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/server";
import type { Property, PropertySettings } from "@/lib/types";

/** Public lookup by slug: RLS returns only ACTIVE properties to anonymous users. */
export const getPublicProperty = cache(async (slug: string) => {
  const sb = createPublicClient();
  const { data: property } = await sb.from("properties").select("*").eq("slug", slug).maybeSingle();
  if (!property) return null;
  const [{ data: settings }, { data: announcements }] = await Promise.all([
    sb.from("property_settings").select("*").eq("property_id", property.id).maybeSingle(),
    sb.from("hotel_announcements").select("id,message,starts_on,ends_on").eq("property_id", property.id).eq("is_active", true).order("created_at", { ascending: false }),
  ]);
  return { property: property as Property, settings: settings as PropertySettings | null, announcements: announcements ?? [] };
});
