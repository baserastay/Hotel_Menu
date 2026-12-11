-- =====================================================================
-- Authorization helpers, Row Level Security, audit triggers, RPCs
-- =====================================================================

-- ---------- helper functions (SECURITY DEFINER so they bypass RLS safely) ----------
create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and is_super_admin and status = 'active')
$$;

create or replace function public.property_role(p_property uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when exists(select 1 from profiles where id = auth.uid() and is_super_admin and status='active') then 'super_admin'
    else (select m.role from property_members m join profiles p on p.id = m.user_id
          where m.user_id = auth.uid() and m.property_id = p_property and p.status = 'active')
  end
$$;

create or replace function public.can_access_property(p_property uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.property_role(p_property) is not null
$$;

create or replace function public.can_admin_property(p_property uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.property_role(p_property) in ('super_admin','property_admin'), false)
$$;

create or replace function public.can_view_qr(p_property uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or exists(
    select 1 from property_members m join profiles p on p.id = m.user_id
    where m.user_id = auth.uid() and m.property_id = p_property and p.status='active'
      and m.role = 'property_admin' and m.can_manage_qr)
$$;

create or replace function public.is_public_property(p_property uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from properties where id = p_property and status = 'active')
$$;

-- ---------- new property initialisation ----------
create or replace function public.init_property() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into property_settings(property_id) values (new.id) on conflict do nothing;
  insert into food_categories(property_id, name, display_order)
  select new.id, c.name, c.ord from (values
    ('Starters',1),('Indian Main Course',2),('Chinese',3),('Continental',4),('Snacks',5),
    ('Rice & Biryani',6),('Breads',7),('Beverages',8),('Desserts',9),('Others',10)) as c(name, ord);
  return new;
end $$;
create trigger trg_property_init after insert on public.properties for each row execute function public.init_property();

-- ---------- reception guard: reception may only change availability ----------
create or replace function public.guard_breakfast_item() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.can_admin_property(old.property_id) then return new; end if;
  if (to_jsonb(new) - 'availability' - 'updated_at') <> (to_jsonb(old) - 'availability' - 'updated_at') then
    raise exception 'Reception staff can only change item availability' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger trg_guard_bmi before update on public.breakfast_menu_items for each row execute function public.guard_breakfast_item();

create or replace function public.stamp_publish() returns trigger language plpgsql as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    new.published_at = now(); new.published_by = auth.uid();
  elsif new.status = 'draft' then
    new.published_at = null; new.published_by = null;
  end if;
  return new;
end $$;
create trigger trg_bm_publish before insert or update on public.breakfast_menus for each row execute function public.stamp_publish();

-- property id may never be changed on any scoped row
create or replace function public.lock_property_id() returns trigger language plpgsql as $$
begin
  if new.property_id is distinct from old.property_id then
    raise exception 'property_id is immutable' using errcode = '42501';
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['food_categories','food_items','daily_food_availability','breakfast_menus',
    'breakfast_menu_items','qr_codes','hotel_announcements','breakfast_schedules'] loop
    execute format('create trigger trg_lock_pid before update on public.%I for each row execute function public.lock_property_id()', t);
  end loop; end $$;

-- ---------- audit trigger ----------
create or replace function public.log_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  o jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  n jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  pid uuid;
  uname text;
  label text;
  s text;
  verb text := lower(case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'updated' else 'deleted' end);
begin
  pid := case when tg_table_name = 'properties' then (r->>'id')::uuid else (r->>'property_id')::uuid end;
  select coalesce(nullif(full_name,''), email) into uname from profiles where id = auth.uid();
  label := coalesce(r->>'name', r->>'title', r->>'message', r->>'id');

  if tg_table_name = 'daily_food_availability' then
    select name into label from food_items where id = (r->>'food_item_id')::uuid;
    s := case when tg_op = 'DELETE' then format('Reset availability of %s for %s', label, r->>'avail_date')
              else format('Marked %s %s for %s', label, r->>'status', r->>'avail_date') end;
  elsif tg_table_name = 'breakfast_menu_items' and tg_op = 'UPDATE'
        and (o->>'availability') is distinct from (n->>'availability')
        and (o - 'availability' - 'updated_at') = (n - 'availability' - 'updated_at') then
    s := format('Marked breakfast item %s %s', label, coalesce(n->>'availability','not updated'));
  elsif tg_table_name = 'breakfast_menus' and tg_op = 'UPDATE' and (o->>'status') <> (n->>'status') then
    s := format('%s breakfast menu for %s', case when n->>'status'='published' then 'Published' else 'Unpublished' end, n->>'menu_date');
  elsif tg_table_name = 'breakfast_menus' then
    s := format('%s breakfast menu for %s', initcap(verb), r->>'menu_date');
  elsif tg_table_name = 'qr_codes' and tg_op = 'INSERT' then
    s := format('Generated QR code "%s"', label);
  elsif tg_table_name = 'qr_codes' and tg_op = 'UPDATE' and (o->>'status') <> (n->>'status') then
    s := format('%s QR code "%s"', case when n->>'status'='active' then 'Reactivated' else 'Deactivated' end, label);
  elsif tg_table_name = 'property_members' then
    s := format('%s staff assignment (%s)', initcap(verb), r->>'role');
  elsif tg_table_name = 'food_items' and tg_op = 'UPDATE' and (o->>'deleted_at') is null and (n->>'deleted_at') is not null then
    s := format('Deleted food item "%s"', label);
  else
    s := format('%s %s "%s"', initcap(verb), replace(tg_table_name,'_',' '), label);
  end if;

  insert into activity_logs(user_id, user_name, property_id, action, entity, entity_id, summary, old_value, new_value)
  values (auth.uid(), coalesce(uname, 'System'), pid, tg_op, tg_table_name, r->>'id', s, o, n);
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['properties','property_settings','property_members','food_categories','food_items',
    'daily_food_availability','breakfast_menus','breakfast_menu_items','qr_codes','hotel_announcements','breakfast_schedules'] loop
    execute format('create trigger trg_audit after insert or update or delete on public.%I for each row execute function public.log_activity()', t);
  end loop; end $$;
-- property_settings has no id column; label falls back gracefully (property_id used as entity scope)

-- ---------- RPCs ----------
-- Resolve a QR code for the public redirect and record an anonymous scan.
create or replace function public.resolve_qr(p_code text)
returns table(slug text, room_number text, qr_status text, property_status text)
language plpgsql security definer set search_path = public as $$
declare q record;
begin
  select qc.id, qc.property_id, qc.room_number, qc.status, p.slug, p.status as pstatus into q
  from qr_codes qc join properties p on p.id = qc.property_id where qc.code = lower(p_code);
  if not found then return; end if;
  if q.status = 'active' and q.pstatus = 'active' then
    insert into qr_scans(qr_id, property_id) values (q.id, q.property_id);
  end if;
  return query select q.slug, q.room_number, q.status, q.pstatus;
end $$;
grant execute on function public.resolve_qr(text) to anon, authenticated;

create or replace function public.touch_last_login() returns void
language sql security definer set search_path = public as $$
  update profiles set last_login_at = now() where id = auth.uid()
$$;

-- ---------- Row Level Security ----------
alter table public.roles enable row level security;
alter table public.profiles enable row level security;
alter table public.properties enable row level security;
alter table public.property_members enable row level security;
alter table public.property_settings enable row level security;
alter table public.breakfast_schedules enable row level security;
alter table public.hotel_announcements enable row level security;
alter table public.food_categories enable row level security;
alter table public.food_items enable row level security;
alter table public.daily_food_availability enable row level security;
alter table public.breakfast_menus enable row level security;
alter table public.breakfast_menu_items enable row level security;
alter table public.qr_codes enable row level security;
alter table public.qr_scans enable row level security;
alter table public.activity_logs enable row level security;
alter table public.app_settings enable row level security;

create policy roles_read on public.roles for select to authenticated using (true);

-- profiles
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or public.is_super_admin() or exists (
    select 1 from property_members m where m.user_id = profiles.id and public.can_admin_property(m.property_id)));
create policy profiles_super_write on public.profiles for update to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- properties: public sees active ones (menu header), staff see assigned, owner sees all
create policy properties_public on public.properties for select to anon, authenticated using (status = 'active');
create policy properties_staff on public.properties for select to authenticated using (public.can_access_property(id));
create policy properties_insert on public.properties for insert to authenticated with check (public.is_super_admin());
create policy properties_update on public.properties for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create policy properties_delete on public.properties for delete to authenticated using (public.is_super_admin());

-- members
create policy members_select on public.property_members for select to authenticated using (
  user_id = auth.uid() or public.can_admin_property(property_id));
create policy members_write on public.property_members for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- settings / schedules / announcements: public read for active properties, admin write
create policy settings_public on public.property_settings for select to anon, authenticated using (public.is_public_property(property_id) or public.can_access_property(property_id));
create policy settings_write on public.property_settings for update to authenticated using (public.can_admin_property(property_id)) with check (public.can_admin_property(property_id));

create policy bs_public on public.breakfast_schedules for select to anon, authenticated using (public.is_public_property(property_id) or public.can_access_property(property_id));
create policy bs_write on public.breakfast_schedules for all to authenticated using (public.can_admin_property(property_id)) with check (public.can_admin_property(property_id));

create policy ann_public on public.hotel_announcements for select to anon, authenticated using ((is_active and public.is_public_property(property_id)) or public.can_access_property(property_id));
create policy ann_write on public.hotel_announcements for all to authenticated using (public.can_admin_property(property_id)) with check (public.can_admin_property(property_id));

-- food categories & items
create policy cat_public on public.food_categories for select to anon, authenticated using (
  (is_active and deleted_at is null and public.is_public_property(property_id)) or public.can_access_property(property_id));
create policy cat_write on public.food_categories for all to authenticated using (public.can_admin_property(property_id)) with check (public.can_admin_property(property_id));

create policy items_public on public.food_items for select to anon, authenticated using (
  (is_active and deleted_at is null and public.is_public_property(property_id)) or public.can_access_property(property_id));
create policy items_write on public.food_items for all to authenticated using (public.can_admin_property(property_id)) with check (public.can_admin_property(property_id));

-- daily availability: any staff member of the property (incl. reception) may write
create policy dfa_public on public.daily_food_availability for select to anon, authenticated using (public.is_public_property(property_id) or public.can_access_property(property_id));
create policy dfa_insert on public.daily_food_availability for insert to authenticated with check (public.can_access_property(property_id));
create policy dfa_update on public.daily_food_availability for update to authenticated using (public.can_access_property(property_id)) with check (public.can_access_property(property_id));
create policy dfa_delete on public.daily_food_availability for delete to authenticated using (public.can_access_property(property_id));

-- breakfast: public sees published only
create policy bm_public on public.breakfast_menus for select to anon, authenticated using (
  (status = 'published' and public.is_public_property(property_id)) or public.can_access_property(property_id));
create policy bm_write on public.breakfast_menus for all to authenticated using (public.can_admin_property(property_id)) with check (public.can_admin_property(property_id));

create policy bmi_public on public.breakfast_menu_items for select to anon, authenticated using (
  public.can_access_property(property_id) or exists (
    select 1 from breakfast_menus bm where bm.id = menu_id and bm.status = 'published' and public.is_public_property(bm.property_id)));
create policy bmi_admin_write on public.breakfast_menu_items for insert to authenticated with check (public.can_admin_property(property_id));
create policy bmi_admin_delete on public.breakfast_menu_items for delete to authenticated using (public.can_admin_property(property_id));
-- reception may update (trigger guard restricts them to the availability column)
create policy bmi_update on public.breakfast_menu_items for update to authenticated using (public.can_access_property(property_id)) with check (public.can_access_property(property_id));

-- QR codes: never readable by the public (resolve_qr RPC is the only public path)
create policy qr_select on public.qr_codes for select to authenticated using (public.can_view_qr(property_id));
create policy qr_write on public.qr_codes for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

create policy scans_select on public.qr_scans for select to authenticated using (public.can_view_qr(property_id));

-- activity logs: read-only; inserts only via SECURITY DEFINER trigger
create policy logs_select on public.activity_logs for select to authenticated using (
  public.is_super_admin() or (property_id is not null and public.can_admin_property(property_id)));
revoke insert, update, delete, truncate on public.activity_logs from anon, authenticated;
revoke insert, update, delete, truncate on public.qr_scans from anon, authenticated;

create policy app_settings_read on public.app_settings for select to anon, authenticated using (true);
create policy app_settings_write on public.app_settings for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

-- ---------- Realtime ----------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.daily_food_availability, public.breakfast_menu_items,
      public.breakfast_menus, public.food_items, public.hotel_announcements;
  end if; end $$;

-- ---------- Storage (images) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media','media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Path convention: <property_id>/<folder>/<file>. Only that property's admins may write.
create policy media_read on storage.objects for select to anon, authenticated using (bucket_id = 'media');
create policy media_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'media' and public.can_admin_property(((storage.foldername(name))[1])::uuid));
create policy media_update on storage.objects for update to authenticated using (
  bucket_id = 'media' and public.can_admin_property(((storage.foldername(name))[1])::uuid));
create policy media_delete on storage.objects for delete to authenticated using (
  bucket_id = 'media' and public.can_admin_property(((storage.foldername(name))[1])::uuid));
