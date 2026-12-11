-- Private per-property settings that guests must never read (property_settings is public).
create table public.property_private (
  property_id       uuid primary key references public.properties(id) on delete cascade,
  order_alert_phone text check (order_alert_phone is null or order_alert_phone ~ '^\+[0-9]{8,15}$'),
  updated_at        timestamptz not null default now()
);
alter table public.property_private enable row level security;
create policy private_admin_read on public.property_private for select to authenticated using (public.can_admin_property(property_id));
create policy private_admin_insert on public.property_private for insert to authenticated with check (public.can_admin_property(property_id));
create policy private_admin_update on public.property_private for update to authenticated using (public.can_admin_property(property_id)) with check (public.can_admin_property(property_id));
create trigger trg_private_updated before update on public.property_private for each row execute function public.set_updated_at();
