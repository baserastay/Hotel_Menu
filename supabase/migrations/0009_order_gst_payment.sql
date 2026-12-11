-- GST on orders, paid / unpaid tracking, and the records page.
alter table public.property_settings
  add column gst_percent numeric(5,2) not null default 0 check (gst_percent between 0 and 28),
  add column gstin text check (gstin is null or gstin ~ '^[0-9A-Z]{15}$');

-- total = subtotal + gst_amount. GST % is copied onto each order so later rate changes never alter old records.
alter table public.orders
  add column subtotal    numeric(10,2) not null default 0 check (subtotal >= 0),
  add column gst_percent numeric(5,2)  not null default 0,
  add column gst_amount  numeric(10,2) not null default 0 check (gst_amount >= 0),
  add column is_paid     boolean not null default false,
  add column paid_at     timestamptz,
  add column paid_by     uuid references public.profiles(id) on delete set null;
update public.orders set subtotal = total;
create index orders_records_idx on public.orders(property_id, created_at);

-- place_order: compute GST from the property's setting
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
  v_sub     numeric(10,2);
  v_gst     numeric(10,2);
  v_count   int;
  v_bad     text;
  existing  record;
begin
  select p.id, p.status, p.timezone, coalesce(s.orders_enabled, true) as enabled, s.orders_paused_message, coalesce(s.gst_percent, 0) as gst
    into prop
    from properties p left join property_settings s on s.property_id = p.id
   where p.slug = lower(p_slug);
  if not found or prop.status <> 'active' then raise exception 'ORDER: This menu is not available right now.'; end if;
  if not prop.enabled then
    raise exception 'ORDER: %', coalesce(nullif(prop.orders_paused_message, ''), 'Online ordering is paused right now. Please call reception.');
  end if;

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

  if (select count(*) from orders o where o.property_id = prop.id and o.room_number = v_room
        and o.created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'ORDER: Too many orders from this room in a short time. Please wait a few minutes or call reception.';
  end if;

  v_today := (now() at time zone prop.timezone)::date;

  create temp table _cart on commit drop as
    select (e->>'id')::uuid as food_item_id, sum((e->>'qty')::int)::int as qty
      from jsonb_array_elements(p_items) e group by 1;
  if exists(select 1 from _cart where qty is null or qty < 1 or qty > 20) then
    raise exception 'ORDER: Quantity must be between 1 and 20 per item.';
  end if;

  select string_agg(coalesce(f.name, 'an item'), ', ') into v_bad
    from _cart c
    left join food_items f on f.id = c.food_item_id and f.property_id = prop.id and f.is_active and f.deleted_at is null
    left join food_categories fc on fc.id = f.category_id and fc.is_active and fc.deleted_at is null
    left join daily_food_availability a on a.food_item_id = f.id and a.avail_date = v_today
   where f.id is null or fc.id is null or a.status = 'unavailable';
  if v_bad is not null then
    raise exception 'ORDER_UNAVAILABLE: Sorry, % is not available right now. Please remove it and try again.', v_bad;
  end if;

  select sum(round(f.price * c.qty, 2)), sum(c.qty) into v_sub, v_count
    from _cart c join food_items f on f.id = c.food_item_id;
  v_gst := round(v_sub * prop.gst / 100, 2);

  perform pg_advisory_xact_lock(hashtext('order_no:' || prop.id::text));
  select coalesce(max(o.order_no), 0) + 1 into v_no from orders o where o.property_id = prop.id;

  insert into orders(property_id, order_no, client_ref, room_number, guest_name, guest_phone, note, item_count, subtotal, gst_percent, gst_amount, total)
  values (prop.id, v_no, p_client_ref, v_room, v_name, v_phone, v_note, v_count, v_sub, prop.gst, v_gst, v_sub + v_gst)
  returning id into v_order;

  insert into order_items(order_id, property_id, food_item_id, name, is_veg, price, qty, line_total)
  select v_order, prop.id, f.id, f.name, f.is_veg, f.price, c.qty, round(f.price * c.qty, 2)
    from _cart c join food_items f on f.id = c.food_item_id;

  return query select o.id, o.order_no, o.guest_token, o.total from orders o where o.id = v_order;
end $$;

create or replace function public.guest_order(p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'order_no', o.order_no, 'status', o.status, 'reject_reason', o.reject_reason,
    'room_number', o.room_number, 'guest_name', o.guest_name, 'note', o.note,
    'subtotal', o.subtotal, 'gst_percent', o.gst_percent, 'gst_amount', o.gst_amount,
    'total', o.total, 'is_paid', o.is_paid, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'property', jsonb_build_object('name', p.name, 'slug', p.slug),
    'reception', s.reception_number,
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty, 'price', i.price, 'line_total', i.line_total, 'is_veg', i.is_veg) order by i.name)
                         from order_items i where i.order_id = o.id), '[]'::jsonb))
  from orders o join properties p on p.id = o.property_id
  left join property_settings s on s.property_id = o.property_id
  where o.guest_token = p_token
$$;

-- Mark orders paid / unpaid (staff). Rejected and cancelled orders have nothing to pay.
create or replace function public.set_orders_paid(p_orders uuid[], p_paid boolean) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if exists(select 1 from orders where id = any(p_orders) and not public.can_access_property(property_id)) then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if exists(select 1 from orders where id = any(p_orders) and status in ('rejected', 'cancelled')) then
    raise exception 'ORDER: Rejected or cancelled orders cannot be marked paid.';
  end if;
  update orders set is_paid = p_paid,
         paid_at = case when p_paid then now() end,
         paid_by = case when p_paid then auth.uid() end
   where id = any(p_orders) and is_paid <> p_paid;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.set_orders_paid(uuid[], boolean) from public, anon;
grant execute on function public.set_orders_paid(uuid[], boolean) to authenticated;
