-- Room list per property. When a property has active rooms, guests can order only for one of them.
-- With no rooms set up, any room number is accepted (older behaviour).
create table public.rooms (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references public.properties(id) on delete cascade,
  room_number  text not null check (room_number ~ '^[A-Za-z0-9/-]([A-Za-z0-9 /-]{0,18}[A-Za-z0-9/-])?$'),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index rooms_property_number_uniq on public.rooms(property_id, lower(room_number));
create trigger trg_rooms_updated before update on public.rooms for each row execute function public.set_updated_at();
create trigger trg_lock_pid before update on public.rooms for each row execute function public.lock_property_id();
create trigger trg_audit after insert or update or delete on public.rooms for each row execute function public.log_activity();

alter table public.rooms enable row level security;
-- guests need the list for the checkout dropdown (room numbers only, no guest data)
create policy rooms_public on public.rooms for select to anon, authenticated using (public.is_public_property(property_id) or public.can_access_property(property_id));
create policy rooms_admin_insert on public.rooms for insert to authenticated with check (public.can_admin_property(property_id));
create policy rooms_admin_update on public.rooms for update to authenticated using (public.can_admin_property(property_id)) with check (public.can_admin_property(property_id));
create policy rooms_admin_delete on public.rooms for delete to authenticated using (public.can_admin_property(property_id));

-- Enforce the list inside place_order: wrap the room check.
create or replace function public.check_order_room() returns trigger
language plpgsql security definer set search_path = public as $$
declare canonical text;
begin
  if exists(select 1 from rooms where property_id = new.property_id and is_active) then
    select room_number into canonical from rooms
     where property_id = new.property_id and is_active and lower(room_number) = lower(btrim(new.room_number));
    if canonical is null then
      raise exception 'ORDER: Room % is not on this hotel''s room list. Pick your room from the list or call reception.', new.room_number;
    end if;
    new.room_number := canonical;  -- store it exactly as the hotel wrote it
  end if;
  return new;
end $$;
create trigger trg_order_room before insert on public.orders for each row execute function public.check_order_room();
