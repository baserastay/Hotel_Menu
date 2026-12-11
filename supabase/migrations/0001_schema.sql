-- =====================================================================
-- Multi-property Hotel QR Menu — core schema
-- Every property-scoped table carries property_id; child tables use
-- composite foreign keys (id, property_id) so a row can never point at
-- a record that belongs to a different property.
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- generic updated_at trigger ----------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ---------- roles (lookup) ----------
create table public.roles (
  key text primary key check (key in ('super_admin','property_admin','reception')),
  label text not null,
  description text
);
insert into public.roles values
  ('super_admin','Super Admin','Owner. Full access to every property.'),
  ('property_admin','Property Admin','Manages one assigned property.'),
  ('reception','Reception Staff','Updates daily availability for one property.');

-- ---------- profiles (1:1 with auth.users) ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  is_super_admin boolean not null default false,
  status text not null default 'active' check (status in ('active','suspended')),
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

-- auto-create profile on signup / admin user creation
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- properties ----------
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  city text not null,
  state text,
  address text,
  contact_number text,
  email text,
  logo_url text,
  cover_url text,
  timezone text not null default 'Asia/Kolkata',
  status text not null default 'active' check (status in ('active','inactive','archived')),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create trigger trg_properties_updated before update on public.properties for each row execute function public.set_updated_at();

-- property "today" in its own timezone
create or replace function public.property_today(p_property uuid) returns date
language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce((select timezone from properties where id = p_property),'Asia/Kolkata'))::date
$$;

-- ---------- membership ----------
create table public.property_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  role text not null references public.roles(key) check (role in ('property_admin','reception')),
  can_manage_qr boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, property_id)
);
create index on public.property_members(property_id);
create trigger trg_members_updated before update on public.property_members for each row execute function public.set_updated_at();

-- ---------- property settings / hotel info ----------
create table public.property_settings (
  property_id uuid primary key references public.properties(id) on delete cascade,
  welcome_message text default 'Welcome! Explore our freshly prepared food menu.',
  reception_number text,
  checkin_info text,
  restaurant_timings text,
  breakfast_start time not null default '07:30',
  breakfast_end time not null default '10:30',
  primary_color text default '#b08d57',
  updated_at timestamptz not null default now()
);
create trigger trg_settings_updated before update on public.property_settings for each row execute function public.set_updated_at();

-- Optional per-weekday breakfast timing overrides (0 = Sunday)
create table public.breakfast_schedules (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null check (end_time > start_time),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, weekday)
);
create trigger trg_bs_updated before update on public.breakfast_schedules for each row execute function public.set_updated_at();

create table public.hotel_announcements (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  message text not null check (length(message) between 1 and 500),
  is_active boolean not null default true,
  starts_on date,
  ends_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.hotel_announcements(property_id);
create trigger trg_ann_updated before update on public.hotel_announcements for each row execute function public.set_updated_at();

-- ---------- food ----------
create table public.food_categories (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  name text not null,
  display_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, property_id)
);
create unique index food_categories_name_uniq on public.food_categories(property_id, lower(name)) where deleted_at is null;
create trigger trg_cat_updated before update on public.food_categories for each row execute function public.set_updated_at();

create table public.food_items (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  category_id uuid not null,
  name text not null check (length(name) between 1 and 120),
  description text,
  price numeric(10,2) not null default 0 check (price >= 0),
  image_url text,
  is_veg boolean not null default true,
  is_featured boolean not null default false,
  is_special boolean not null default false,
  display_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, property_id),
  foreign key (category_id, property_id) references public.food_categories(id, property_id)
);
create index on public.food_items(property_id, category_id);
create trigger trg_items_updated before update on public.food_items for each row execute function public.set_updated_at();

-- Date-specific availability. No row for (item, date) = "not updated".
create table public.daily_food_availability (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null,
  food_item_id uuid not null,
  avail_date date not null,
  status text not null check (status in ('available','unavailable')),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (food_item_id, avail_date),
  foreign key (food_item_id, property_id) references public.food_items(id, property_id) on delete cascade
);
create index on public.daily_food_availability(property_id, avail_date);
create or replace function public.stamp_updated_by() returns trigger language plpgsql as $$
begin new.updated_by = auth.uid(); new.updated_at = now(); return new; end $$;
create trigger trg_dfa_stamp before insert or update on public.daily_food_availability for each row execute function public.stamp_updated_by();

-- ---------- breakfast ----------
create table public.breakfast_menus (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  menu_date date not null,
  title text not null default 'Today''s Breakfast',
  start_time time not null,
  end_time time not null,
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  published_by uuid references public.profiles(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, menu_date),
  unique (id, property_id),
  check (end_time > start_time)
);
create trigger trg_bm_updated before update on public.breakfast_menus for each row execute function public.set_updated_at();

create table public.breakfast_menu_items (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null,
  menu_id uuid not null,
  name text not null check (length(name) between 1 and 120),
  description text,
  price numeric(10,2) check (price is null or price >= 0),
  image_url text,
  is_veg boolean not null default true,
  availability text check (availability in ('available','unavailable')), -- null = not updated
  display_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (menu_id, property_id) references public.breakfast_menus(id, property_id) on delete cascade
);
create index on public.breakfast_menu_items(menu_id);
create trigger trg_bmi_updated before update on public.breakfast_menu_items for each row execute function public.set_updated_at();

-- ---------- QR codes ----------
create table public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  code text not null unique default lower(substr(replace(gen_random_uuid()::text,'-',''),1,10)),
  name text not null check (length(name) between 1 and 80),
  room_number text,
  status text not null default 'active' check (status in ('active','inactive')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index qr_room_uniq on public.qr_codes(property_id, room_number) where room_number is not null;
create index on public.qr_codes(property_id);
create trigger trg_qr_updated before update on public.qr_codes for each row execute function public.set_updated_at();

-- Privacy-friendly scan analytics: only which QR and when. No IP, no UA.
create table public.qr_scans (
  id bigint generated always as identity primary key,
  qr_id uuid not null references public.qr_codes(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  scanned_at timestamptz not null default now()
);
create index on public.qr_scans(property_id, scanned_at);

-- ---------- activity logs (append-only) ----------
create table public.activity_logs (
  id bigint generated always as identity primary key,
  user_id uuid,
  user_name text,
  property_id uuid references public.properties(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  summary text,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz not null default now()
);
create index on public.activity_logs(property_id, created_at desc);
create index on public.activity_logs(created_at desc);

-- ---------- global settings ----------
create table public.app_settings (
  id boolean primary key default true check (id),
  app_name text not null default 'Hotel Menu Cloud',
  default_timezone text not null default 'Asia/Kolkata',
  support_email text,
  updated_at timestamptz not null default now()
);
insert into public.app_settings default values;
