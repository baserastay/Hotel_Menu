# Hotel Menu Cloud: multi-property QR menu & management

Next.js 15 (App Router) · TypeScript · Tailwind · Supabase (Postgres + RLS, Auth, Realtime, Storage) · Zod · React Hook Form.

## Interfaces
- **Master Admin** `/admin`: owner; "All Properties" switcher, properties, QR codes, menus, availability, breakfast, users, logs, reports, settings.
- **Property Admin / Reception** `/admin`: same portal, automatically restricted to the assigned property.
- **Guest menu** `/menu/<slug>` (+ `/breakfast`, `/info`). QR codes encode `/q/<code>`, which redirects to the property menu with the room number.

## Security model
All permissions are enforced in Postgres (`supabase/migrations/0002_security.sql`) and re-checked in server actions:
- RLS on every table via `is_super_admin()`, `property_role()`, `can_admin_property()`.
- Composite foreign keys `(id, property_id)` make cross-property references impossible.
- `property_id` is immutable on every scoped row (trigger).
- Reception can change only `availability` on breakfast items (trigger guard).
- Activity logs are written only by a SECURITY DEFINER trigger; no one can edit them.
- The public can read only active properties and published content; QR table is never public.
- The service-role key is used server-side only for Supabase Auth admin calls, after a Super Admin check.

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
