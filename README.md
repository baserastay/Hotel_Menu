# Hotel Menu Cloud: multi-property QR menu & management

Next.js 15 (App Router) · TypeScript · Tailwind · Supabase (Postgres + RLS, Auth, Realtime, Storage) · Zod · React Hook Form.

## Interfaces
- **Master Admin** `/admin`: owner; "All Properties" switcher, properties, QR codes, menus, availability, breakfast, users, logs, reports, settings.
- **Property Admin / Reception** `/admin`: same portal, automatically restricted to the assigned property.
- **Guest menu** `/menu/<slug>` (+ `/breakfast`, `/info`). Each property has one permanent QR code. It encodes `/q/<code>`, which redirects to the property menu.
- **Guest ordering**: guests add items to a cart, enter room number + name (+ optional phone) and order. They track the order at `/menu/<slug>/order/<token>` and can cancel until it is accepted. Payment happens at delivery / on the room bill.
- **Orders** `/admin/orders`: owner, property admin and reception see new orders live with a chime, then accept → preparing → delivered, or reject with a reason. Admins can pause ordering and set a WhatsApp/SMS alert number (Twilio, optional: see `.env.example`).

## Security model
All permissions are enforced in Postgres (`supabase/migrations/0002_security.sql`) and re-checked in server actions:
- RLS on every table via `is_super_admin()`, `property_role()`, `can_admin_property()`.
- Composite foreign keys `(id, property_id)` make cross-property references impossible.
- `property_id` is immutable on every scoped row (trigger).
- Reception can change only `availability` on breakfast items (trigger guard).
- Activity logs are written only by a SECURITY DEFINER trigger; no one can edit them.
- The public can read only active properties and published content; QR table is never public.
- The service-role key is used server-side only for Supabase Auth admin calls, after a Super Admin check.

## Ordering rules (`supabase/migrations/0007_orders.sql`)
- Guests never write tables directly: `place_order()` checks the property is active and accepting orders, every item belongs to it, is on the menu and is not marked unavailable today, quantities are 1–20, and max 30 lines.
- Prices and names come from the database and are snapshotted on the order, so later menu edits never change old orders.
- `client_ref` makes ordering idempotent: a double tap or network retry returns the same order.
- Max 5 orders per room in 10 minutes. Per-property order numbers.
- GST % (Admin → Orders → Order settings) is added on top of menu prices and copied onto each order, so changing the rate never alters old orders.
- Orders are paid / unpaid (`set_orders_paid()`); rejected and cancelled orders cannot be marked paid and never count in sales.
- **Order Records** `/admin/records`: any date range (default this month), filters by room / status / payment, sales summary, room-wise unpaid totals for checkout, day-wise totals, top items, and CSV download for Excel.
- Staff status changes go through `update_order_status()`, which allows only valid transitions and needs a reason to reject.

## Daily logic
- Availability is stored per `(item, date)`. No row = **"Availability not updated"** (grey). Nothing carries over from yesterday.
- "Today" is computed in each property's timezone.
- Breakfast menus are per property and date; guests see only a **published** menu for **today**. Future published menus go live automatically on their date.

## Local setup
Requires Node 20+, Docker Desktop (about 15 GB of free disk space).
```bash
npm install
npx supabase start             # prints API URL, anon key, service_role key
cp .env.example .env.local      # paste those keys
npx supabase db reset           # applies migrations
npm run seed                    # 5 demo properties + users
npm run test:security           # RLS isolation tests (should all PASS)
npm run dev                     # http://localhost:3000
```
Demo logins (password `Demo@12345`): `owner@demo.com`, `gurugram.admin@demo.com`, `gurugram.reception@demo.com`, and the same pattern for delhi, noida, jaipur and dehradun.

## Hosted Supabase / production
1. Create a Supabase project, then run `npx supabase link --project-ref <ref>` and `npx supabase db push`.
2. Set env vars on your host (e.g. Vercel): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only), `NEXT_PUBLIC_SITE_URL` = your final domain (**QR codes encode this; set it before printing**).
3. Supabase → Auth → URL configuration: add `https://yourdomain.com/auth/callback`. Configure SMTP for invitations and password resets.
4. Realtime is enabled by the migration for the relevant tables.
5. Run `npm run seed` only if you want demo data. Otherwise create the owner by signing up a user, then `update profiles set is_super_admin = true where email = '...'`.
# Hotel_Menu
