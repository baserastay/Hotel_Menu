export type Role = "super_admin" | "property_admin" | "reception";
export type Availability = "available" | "unavailable" | null;

export interface Property {
  id: string; name: string; slug: string; city: string; state: string | null; address: string | null;
  contact_number: string | null; email: string | null; logo_url: string | null; cover_url: string | null;
  timezone: string; status: "active" | "inactive" | "archived"; description: string | null; created_at: string;
}
export interface PropertySettings {
  property_id: string; welcome_message: string | null; reception_number: string | null; checkin_info: string | null;
  restaurant_timings: string | null; breakfast_start: string; breakfast_end: string; primary_color: string | null;
  orders_enabled: boolean; orders_paused_message: string | null; gst_percent: number; gstin: string | null;
}
export interface Category { id: string; property_id: string; name: string; display_order: number; is_active: boolean }
export interface FoodItem {
  id: string; property_id: string; category_id: string; name: string; description: string | null; price: number;
  image_url: string | null; is_veg: boolean; is_featured: boolean; is_special: boolean; display_order: number; is_active: boolean;
}
export interface BreakfastMenu {
  id: string; property_id: string; menu_date: string; title: string; start_time: string; end_time: string;
  status: "draft" | "published"; published_at: string | null; notes: string | null;
}
export interface BreakfastItem {
  id: string; property_id: string; menu_id: string; name: string; description: string | null; price: number | null;
  image_url: string | null; is_veg: boolean; availability: Availability; display_order: number;
}
export interface QrCode {
  id: string; property_id: string; code: string; name: string;
  status: "active" | "inactive"; created_at: string;
}

export type OrderStatus = "placed" | "accepted" | "preparing" | "delivered" | "rejected" | "cancelled";
export const OPEN_ORDER_STATUSES: OrderStatus[] = ["placed", "accepted", "preparing"];
export interface OrderLine { name: string; qty: number; price: number; line_total: number; is_veg: boolean }
export interface Order {
  id: string; property_id: string; order_no: number; room_number: string; guest_name: string; guest_phone: string | null;
  note: string | null; status: OrderStatus; reject_reason: string | null; item_count: number;
  subtotal: number; gst_percent: number; gst_amount: number; total: number; is_paid: boolean; paid_at: string | null;
  created_at: string; updated_at: string; order_items: OrderLine[];
}
export interface GuestOrder {
  order_no: number; status: OrderStatus; reject_reason: string | null; room_number: string; guest_name: string; note: string | null;
  subtotal: number; gst_percent: number; gst_amount: number; total: number; is_paid: boolean;
  created_at: string; updated_at: string; property: { name: string; slug: string }; reception: string | null; items: OrderLine[];
}
