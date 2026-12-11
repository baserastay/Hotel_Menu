// Verifies data isolation using REAL logins (RLS enforced). Run after `npm run seed`.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
try { for (const l of readFileSync(".env.local", "utf8").split("\n")) { const m = l.match(/^([A-Z_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2]; } } catch {}
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const login = async (email) => { const c = createClient(URL, KEY, { auth: { persistSession: false } }); const r = await c.auth.signInWithPassword({ email, password: "Demo@12345" }); if (r.error) throw r.error; return c; };
let failed = 0; const ok = (cond, msg) => { console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`); if (!cond) failed++; };

const owner = await login("owner@demo.com");
const props = (await owner.from("properties").select("id,slug")).data;
const id = Object.fromEntries(props.map((p) => [p.slug, p.id]));
ok(props.length >= 5, "Super Admin sees all properties");

const gAdmin = await login("gurugram.admin@demo.com");
const dItem = (await owner.from("food_items").select("id,category_id").eq("property_id", id.delhi).limit(1)).data[0];
await owner.from("food_items").update({ is_active: false }).eq("id", dItem.id);
ok(((await gAdmin.from("food_items").select("id").eq("id", dItem.id)).data ?? []).length === 0, "Gurugram admin cannot read Delhi's hidden (non-public) items");
await owner.from("food_items").update({ is_active: true }).eq("id", dItem.id);
ok(((await gAdmin.from("qr_codes").select("id").eq("property_id", id.delhi)).data ?? []).length === 0, "Gurugram admin cannot see Delhi QR codes");
ok(((await gAdmin.from("activity_logs").select("id").eq("property_id", id.delhi)).data ?? []).length === 0, "Gurugram admin cannot see Delhi logs");
let r = await gAdmin.from("food_items").update({ price: 1 }).eq("id", dItem.id).select("id");
ok(!r.data?.length, "Gurugram admin cannot UPDATE a Delhi item");
r = await gAdmin.from("daily_food_availability").insert({ property_id: id.delhi, food_item_id: dItem.id, avail_date: "2030-01-01", status: "unavailable" });
ok(!!r.error, "Gurugram admin cannot set Delhi availability (forged property_id)");
const gCat = (await gAdmin.from("food_categories").select("id").eq("property_id", id.gurugram).limit(1)).data[0];
r = await gAdmin.from("food_items").insert({ property_id: id.gurugram, category_id: dItem.category_id, name: "x" });
ok(!!r.error, "Cannot attach a Gurugram item to a Delhi category");
r = await gAdmin.from("qr_codes").insert({ property_id: id.gurugram, name: "hack" });
ok(!!r.error, "Property admin cannot generate QR codes");
r = await gAdmin.from("profiles").update({ is_super_admin: true }).eq("email", "gurugram.admin@demo.com").select("id");
ok(!r.data?.length, "Property admin cannot promote themselves");
r = await gAdmin.from("property_members").update({ property_id: id.delhi }).eq("property_id", id.gurugram).select("id");
ok(!r.data?.length, "Property admin cannot change their property assignment");
ok(!(await gAdmin.from("activity_logs").delete().gte("id", 0)).data?.length, "Logs cannot be deleted");

const rec = await login("gurugram.reception@demo.com");
const gItem = (await rec.from("food_items").select("id").eq("property_id", id.gurugram).limit(1)).data[0];
r = await rec.from("daily_food_availability").upsert({ property_id: id.gurugram, food_item_id: gItem.id, avail_date: "2030-01-01", status: "available" }, { onConflict: "food_item_id,avail_date" });
ok(!r.error, "Reception CAN update own property availability");
r = await rec.from("food_items").update({ price: 1 }).eq("id", gItem.id).select("id");
ok(!r.data?.length, "Reception cannot edit food items");
r = await rec.from("food_items").insert({ property_id: id.gurugram, category_id: gCat.id, name: "x" });
ok(!!r.error, "Reception cannot add food items");
r = await rec.from("properties").update({ name: "x" }).eq("id", id.gurugram).select("id");
ok(!r.data?.length, "Reception cannot modify property information");
const bItem = (await rec.from("breakfast_menu_items").select("id").eq("property_id", id.gurugram).limit(1)).data[0];
ok(!(await rec.from("breakfast_menu_items").update({ availability: "unavailable" }).eq("id", bItem.id)).error, "Reception CAN toggle breakfast availability");
ok(!!(await rec.from("breakfast_menu_items").update({ name: "hacked" }).eq("id", bItem.id)).error, "Reception cannot rename breakfast items");

const anon = createClient(URL, KEY, { auth: { persistSession: false } });
ok(((await anon.from("qr_codes").select("id")).data ?? []).length === 0, "Public cannot list QR codes");
ok(((await anon.from("activity_logs").select("id")).data ?? []).length === 0, "Public cannot read logs");
ok(((await anon.from("profiles").select("id")).data ?? []).length === 0, "Public cannot read staff profiles");
ok(((await anon.from("breakfast_menus").select("status").eq("status", "draft")).data ?? []).length === 0, "Public cannot see draft breakfasts");
await owner.from("daily_food_availability").delete().eq("avail_date", "2030-01-01");
console.log(failed ? `\n${failed} FAILED` : "\nAll security checks passed"); process.exit(failed ? 1 : 0);
