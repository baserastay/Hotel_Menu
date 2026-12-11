import { z } from "zod";

const opt = z.string().trim().max(500).optional().nullable().transform((v) => (v ? v : null));
const time = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Use HH:MM");
export const uuid = z.string().uuid();
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const propertySchema = z.object({
  name: z.string().trim().min(2, "Required").max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Lowercase letters, numbers and dashes only").max(60),
  city: z.string().trim().min(2, "Required").max(80),
  state: opt,
  address: opt,
  contact_number: opt,
  email: z.string().trim().email("Invalid email").optional().nullable().or(z.literal("")).transform((v) => v || null),
  logo_url: opt,
  cover_url: opt,
  timezone: z.string().trim().min(3).max(60),
  status: z.enum(["active", "inactive", "archived"]),
  description: z.string().trim().max(2000).optional().nullable().transform((v) => v || null),
});
export type PropertyInput = z.input<typeof propertySchema>;

export const settingsSchema = z.object({
  welcome_message: opt,
  reception_number: opt,
  checkin_info: opt,
  restaurant_timings: opt,
  breakfast_start: time,
  breakfast_end: time,
}).refine((v) => v.breakfast_end > v.breakfast_start, { message: "End must be after start", path: ["breakfast_end"] });

export const categorySchema = z.object({
  name: z.string().trim().min(1).max(60),
  display_order: z.coerce.number().int().min(0).max(9999),
  is_active: z.boolean(),
});

export const foodItemSchema = z.object({
  name: z.string().trim().min(1, "Required").max(120),
  description: z.string().trim().max(400).optional().nullable().transform((v) => v || null),
  price: z.coerce.number().min(0).max(1_000_000),
  category_id: uuid,
  image_url: opt,
  is_veg: z.boolean(),
  is_featured: z.boolean(),
  is_special: z.boolean(),
  display_order: z.coerce.number().int().min(0).max(9999),
  is_active: z.boolean(),
});
export type FoodItemInput = z.input<typeof foodItemSchema>;

export const breakfastMenuSchema = z.object({
  menu_date: isoDate,
  title: z.string().trim().min(1).max(80),
  start_time: time,
  end_time: time,
  notes: z.string().trim().max(300).optional().nullable().transform((v) => v || null),
}).refine((v) => v.end_time > v.start_time, { message: "End must be after start", path: ["end_time"] });

export const breakfastItemSchema = z.object({
  name: z.string().trim().min(1, "Required").max(120),
  description: z.string().trim().max(300).optional().nullable().transform((v) => v || null),
  price: z.union([z.literal(""), z.null(), z.coerce.number().min(0)]).optional().transform((v) => (v === "" || v === undefined ? null : v)),
  image_url: opt,
  is_veg: z.boolean(),
  display_order: z.coerce.number().int().min(0).max(999),
});

export const qrSchema = z.object({
  property_id: uuid,
  name: z.string().trim().min(1, "Required").max(80),
});

export const userSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, "At least 8 characters").max(72).optional().or(z.literal("")),
  role: z.enum(["super_admin", "property_admin", "reception"]),
  property_id: uuid.optional().nullable().or(z.literal("")),
  can_manage_qr: z.boolean().default(true),
  invite: z.boolean().default(false),
});
