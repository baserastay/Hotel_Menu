// Seeds 5 independent demo properties + demo users. Usage: npm run seed
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
try { for (const l of readFileSync(".env.local", "utf8").split("\n")) { const m = l.match(/^([A-Z_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2]; } } catch {}
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const must = (r) => { if (r.error) throw r.error; return r.data; };
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + 864e5));

const PROPS = [
  ["Gurugram Grand", "gurugram", "Gurugram", "Haryana", 101], ["Delhi Residency", "delhi", "New Delhi", "Delhi", 201],
  ["Noida Suites", "noida", "Noida", "Uttar Pradesh", 301], ["Jaipur Palace Inn", "jaipur", "Jaipur", "Rajasthan", 401],
  ["Dehradun Retreat", "dehradun", "Dehradun", "Uttarakhand", 501],
];
const MENU = {
  "Starters": [["Paneer Tikka", 320, 1], ["Chicken Tikka", 380, 0], ["Hara Bhara Kebab", 260, 1]],
  "Indian Main Course": [["Paneer Butter Masala", 340, 1], ["Dal Makhani", 280, 1], ["Chicken Curry", 390, 0], ["Butter Chicken", 420, 0]],
  "Chinese": [["Veg Hakka Noodles", 240, 1], ["Chilli Chicken", 330, 0]],
  "Continental": [["Grilled Chicken Steak", 450, 0], ["Pasta Arrabbiata", 310, 1]],
  "Snacks": [["French Fries", 160, 1], ["Club Sandwich", 260, 0]],
  "Rice & Biryani": [["Veg Biryani", 290, 1], ["Chicken Biryani", 380, 0], ["Jeera Rice", 180, 1]],
  "Breads": [["Butter Naan", 70, 1], ["Tandoori Roti", 40, 1]],
  "Beverages": [["Masala Chai", 80, 1], ["Cold Coffee", 160, 1], ["Fresh Lime Soda", 120, 1]],
  "Desserts": [["Gulab Jamun", 120, 1], ["Brownie with Ice Cream", 220, 1]],
};
const BREAKFAST = [["Aloo Paratha", "With curd & pickle", 1], ["Poha", "Light & fluffy", 1], ["Idli Sambhar", null, 1], ["Masala Omelette", null, 0], ["Bread Butter", null, 1], ["Fresh Juice", "Seasonal", 1], ["Tea / Coffee", null, 1]];

async function user(email, full_name, password = "Demo@12345") {
  const list = must(await sb.auth.admin.listUsers({ perPage: 1000 }));
  let u = list.users.find((x) => x.email === email);
  if (!u) u = must(await sb.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } })).user;
  must(await sb.from("profiles").upsert({ id: u.id, email, full_name }));
  return u.id;
}

const owner = await user("owner@demo.com", "Hotel Owner");
must(await sb.from("profiles").update({ is_super_admin: true }).eq("id", owner));

for (const [i, [name, slug, city, state, room]] of PROPS.entries()) {
  let p = must(await sb.from("properties").select("id").eq("slug", slug).maybeSingle());
  if (p) { console.log(`skip ${slug} (exists)`); continue; }
  p = must(await sb.from("properties").insert({ name, slug, city, state, address: `${10 + i} Main Road, ${city}`, contact_number: `+91 98${i}00 0000${i}`, email: `${slug}@demo-hotels.com`, description: `A boutique stay in the heart of ${city}.` }).select("id").single());
  must(await sb.from("property_settings").update({ reception_number: `+91 11 4000 ${room}`, restaurant_timings: "12:00 PM – 11:00 PM", checkin_info: "Check-in 2 PM · Check-out 11 AM" }).eq("property_id", p.id));
  const cats = must(await sb.from("food_categories").select("id,name").eq("property_id", p.id));
  const items = [];
  let order = 0;
  for (const [cat, list] of Object.entries(MENU)) {
    const c = cats.find((x) => x.name === cat);
    for (const [n, price, veg] of list) items.push({ property_id: p.id, category_id: c.id, name: n, price: price + i * 10, is_veg: !!veg, display_order: order++, description: `House-style ${n.toLowerCase()}`, is_special: n === "Dal Makhani" && i % 2 === 0, is_featured: n === "Paneer Tikka" });
  }
  const rows = must(await sb.from("food_items").insert(items).select("id,name"));
  // varied, property-specific availability for TODAY only (some items left "not updated")
  const avail = rows.filter((_, k) => (k + i) % 5 !== 0).map((r, k) => ({ property_id: p.id, food_item_id: r.id, avail_date: today, status: (k + i) % 4 === 0 ? "unavailable" : "available" }));
  must(await sb.from("daily_food_availability").insert(avail));
  for (const [date, status] of [[today, "published"], [tomorrow, i === 0 ? "published" : "draft"]]) {
    const m = must(await sb.from("breakfast_menus").insert({ property_id: p.id, menu_date: date, start_time: "07:30", end_time: "10:30", status, title: "Today's Breakfast" }).select("id").single());
    must(await sb.from("breakfast_menu_items").insert(BREAKFAST.map(([n, d, v], k) => ({ property_id: p.id, menu_id: m.id, name: n, description: d, is_veg: !!v, display_order: k, availability: date === today ? (n === "Bread Butter" ? "unavailable" : "available") : null }))));
  }
  must(await sb.from("qr_codes").insert([{ property_id: p.id, name: "Main Restaurant" }, ...[0, 1, 2].map((k) => ({ property_id: p.id, name: `Room ${room + k}`, room_number: String(room + k) }))]));
  must(await sb.from("hotel_announcements").insert({ property_id: p.id, message: "Complimentary evening tea at the lobby lounge, 5–6 PM." }));
  const admin = await user(`${slug}.admin@demo.com`, `${city} Admin`);
  const rec = await user(`${slug}.reception@demo.com`, `${city} Reception`);
  must(await sb.from("property_members").upsert([{ user_id: admin, property_id: p.id, role: "property_admin" }, { user_id: rec, property_id: p.id, role: "reception" }], { onConflict: "user_id,property_id" }));
  console.log(`seeded ${name}`);
}
console.log("\nDone. All demo passwords: Demo@12345\n owner@demo.com · <slug>.admin@demo.com · <slug>.reception@demo.com");
