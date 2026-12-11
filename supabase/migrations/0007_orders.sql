-- Guest ordering from the property's QR menu.
-- Guests are anonymous: they place, view and cancel orders only through the
-- security-definer RPCs below, identified by a secret per-order token.
-- Staff (owner, property admin, reception) read orders through RLS and change
-- status through update_order_status().

alter table public.property_settings
  add column orders_enabled boolean not null default true,
  add column orders_paused_message text;

create table public.orders (
  id            uuid primary key default gen_random_uuid(),
  property_id   uuid not null references public.properties(id) on delete cascade,
  order_no      int  not null,
  guest_token   uuid not null default gen_random_uuid() unique,
  client_ref    uuid not null,                       -- idempotency key from the guest's device
  room_number   text not null check (length(room_number) between 1 and 20),
  guest_name    text not null check (length(guest_name) between 1 and 80),
  guest_phone   text check (guest_phone is null or guest_phone ~ '^\+?[0-9 ]{7,16}$'),
  note          text check (note is null or length(note) <= 300),
  status        text not null default 'placed'
                check (status in ('placed','accepted','preparing','delivered','rejected','cancelled')),
  reject_reason text check (reject_reason is null or length(reject_reason) <= 200),
  item_count    int not null check (item_count > 0),
  total         numeric(10,2) not null check (total >= 0),
  handled_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (property_id, order_no),
  unique (property_id, client_ref)
);
create index orders_property_created_idx on public.orders(property_id, created_at desc);
create index orders_open_idx on public.orders(property_id, status) where status in ('placed','accepted','preparing');

create table public.order_items (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders(id) on delete cascade,
  property_id  uuid not null references public.properties(id) on delete cascade,
  food_item_id uuid references public.food_items(id) on delete set null,  -- snapshot below survives item deletion
  name         text not null,
  is_veg       boolean not null,
  price        numeric(10,2) not null check (price >= 0),
  qty          int not null check (qty between 1 and 20),
  line_total   numeric(10,2) not null
);
create index order_items_order_idx on public.order_items(order_id);

create trigger trg_orders_updated before update on public.orders for each row execute function public.set_updated_at();

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
-- Staff of the property can read. No direct writes for anyone: everything goes through the RPCs.
create policy orders_staff_read on public.orders for select to authenticated using (public.can_access_property(property_id));
create policy order_items_staff_read on public.order_items for select to authenticated using (public.can_access_property(property_id));

alter publication supabase_realtime add table public.orders;

-- ---------- place_order (anon) ----------
-- p_items: [{"id": "<food_item uuid>", "qty": 2}, ...]
-- Prices, names and availability are read from the database, never trusted from the client.
create or replace function public.place_order(
  p_slug text, p_client_ref uuid, p_room text, p_name text, p_phone text, p_note text, p_items jsonb
) returns table(order_id uuid, order_no int, guest_token uuid, total numeric)
language plpgsql security definer set search_path = public as $$
declare
  prop      record;
  v_room    text := btrim(coalesce(p_room, ''));
  v_name    text := btrim(coalesce(p_name, ''));
  v_phone   text := nullif(btrim(coalesce(p_phone, '')), '');
  v_note    text := nullif(btrim(coalesce(p_note, '')), '');
  v_today   date;
  v_order   uuid;
  v_no      int;
  v_total   numeric(10,2);
  v_count   int;
  v_lines   int;
  v_bad     text;
  existing  record;
begin
  select p.id, p.status, p.timezone, coalesce(s.orders_enabled, true) as enabled, s.orders_paused_message
    into prop
    from properties p left join property_settings s on s.property_id = p.id
   where p.slug = lower(p_slug);
  if not found or prop.status <> 'active' then raise exception 'ORDER: This menu is not available right now.'; end if;
  if not prop.enabled then
    raise exception 'ORDER: %', coalesce(nullif(prop.orders_paused_message, ''), 'Online ordering is paused right now. Please call reception.');
  end if;

  -- double tap / network retry: return the order that was already created
  select o.id, o.order_no, o.guest_token, o.total into existing
    from orders o where o.property_id = prop.id and o.client_ref = p_client_ref;
  if found then
    return query select existing.id, existing.order_no, existing.guest_token, existing.total;
    return;
  end if;

  if v_room = '' or length(v_room) > 20 or v_room !~ '^[A-Za-z0-9 /-]+$' then raise exception 'ORDER: Enter a valid room number.'; end if;
  if v_name = '' or length(v_name) > 80 then raise exception 'ORDER: Enter your name.'; end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9 ]{7,16}$' then raise exception 'ORDER: Enter a valid phone number.'; end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'ORDER: Note is too long (300 characters max).'; end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'ORDER: Your cart is empty.'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'ORDER: Too many different items in one order (30 max).'; end if;

  -- anti-spam: limit orders per room
  if (select count(*) from orders o where o.property_id = prop.id and o.room_number = v_room
        and o.created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'ORDER: Too many orders from this room in a short time. Please wait a few minutes or call reception.';
  end if;

  v_today := (now() at time zone prop.timezone)::date;

  -- merge duplicate lines and validate quantities
  create temp table _cart on commit drop as
    select (e->>'id')::uuid as food_item_id, sum((e->>'qty')::int)::int as qty
      from jsonb_array_elements(p_items) e
     group by 1;
  if exists(select 1 from _cart where qty is null or qty < 1 or qty > 20) then
    raise exception 'ORDER: Quantity must be between 1 and 20 per item.';
  end if;

  -- every item must belong to this property, be visible on the menu and not be marked unavailable today
  select string_agg(coalesce(f.name, 'an item'), ', ') into v_bad
    from _cart c
    left join food_items f on f.id = c.food_item_id and f.property_id = prop.id
         and f.is_active and f.deleted_at is null
    left join food_categories fc on fc.id = f.category_id and fc.is_active and fc.deleted_at is null
    left join daily_food_availability a on a.food_item_id = f.id and a.avail_date = v_today
   where f.id is null or fc.id is null or a.status = 'unavailable';
  if v_bad is not null then
    raise exception 'ORDER_UNAVAILABLE: Sorry, % is not available right now. Please remove it and try again.', v_bad;
  end if;

  select sum(round(f.price * c.qty, 2)), sum(c.qty), count(*) into v_total, v_count, v_lines
    from _cart c join food_items f on f.id = c.food_item_id;

  -- per-property running order number (serialised per property)
  perform pg_advisory_xact_lock(hashtext('order_no:' || prop.id::text));
  select coalesce(max(o.order_no), 0) + 1 into v_no from orders o where o.property_id = prop.id;

  insert into orders(property_id, order_no, client_ref, room_number, guest_name, guest_phone, note, item_count, total)
  values (prop.id, v_no, p_client_ref, v_room, v_name, v_phone, v_note, v_count, v_total)
  returning id into v_order;

  insert into order_items(order_id, property_id, food_item_id, name, is_veg, price, qty, line_total)
  select v_order, prop.id, f.id, f.name, f.is_veg, f.price, c.qty, round(f.price * c.qty, 2)
    from _cart c join food_items f on f.id = c.food_item_id;

  return query select o.id, o.order_no, o.guest_token, o.total from orders o where o.id = v_order;
end $$;

-- ---------- guest_order (anon): view one order by its secret token ----------
create or replace function public.guest_order(p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'order_no', o.order_no, 'status', o.status, 'reject_reason', o.reject_reason,
    'room_number', o.room_number, 'guest_name', o.guest_name, 'note', o.note,
    'total', o.total, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'property', jsonb_build_object('name', p.name, 'slug', p.slug),
    'reception', s.reception_number,
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty, 'price', i.price, 'line_total', i.line_total, 'is_veg', i.is_veg) order by i.name)
                         from order_items i where i.order_id = o.id), '[]'::jsonb))
  from orders o join properties p on p.id = o.property_id
  left join property_settings s on s.property_id = o.property_id
  where o.guest_token = p_token
$$;

-- ---------- cancel_guest_order (anon): only before the kitchen accepts it ----------
create or replace function public.cancel_guest_order(p_token uuid) returns text
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  select status into st from orders where guest_token = p_token for update;
  if not found then raise exception 'ORDER: Order not found.'; end if;
  if st = 'cancelled' then return st; end if;
  if st <> 'placed' then raise exception 'ORDER: This order is already being prepared. Please call reception to change it.'; end if;
  update orders set status = 'cancelled' where guest_token = p_token;
  return 'cancelled';
end $$;

-- ---------- update_order_status (staff) ----------
create or replace function public.update_order_status(p_order uuid, p_status text, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare o record;
begin
  select id, property_id, status into o from orders where id = p_order for update;
  if not found then raise exception 'ORDER: Order not found.'; end if;
  if not public.can_access_property(o.property_id) then raise exception 'permission denied' using errcode = '42501'; end if;
  if o.status = p_status then return; end if;  -- two staff clicking the same button
  if not (
       (o.status = 'placed'    and p_status in ('accepted', 'rejected'))
    or (o.status = 'accepted'  and p_status in ('preparing', 'delivered', 'rejected'))
    or (o.status = 'preparing' and p_status in ('delivered', 'rejected'))
  ) then
    raise exception 'ORDER: This order is already %. Refresh to see the latest status.', o.status;
  end if;
  if p_status = 'rejected' and nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'ORDER: Give a reason so the guest knows why.';
  end if;
  update orders
     set status = p_status,
         reject_reason = case when p_status = 'rejected' then left(btrim(p_reason), 200) else reject_reason end,
         handled_by = auth.uid()
   where id = p_order;
end $$;

revoke all on function public.place_order(text, uuid, text, text, text, text, jsonb) from public;
revoke all on function public.guest_order(uuid) from public;
revoke all on function public.cancel_guest_order(uuid) from public;
revoke all on function public.update_order_status(uuid, text, text) from public, anon;
grant execute on function public.place_order(text, uuid, text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.guest_order(uuid) to anon, authenticated;
grant execute on function public.cancel_guest_order(uuid) to anon, authenticated;
grant execute on function public.update_order_status(uuid, text, text) to authenticated;
