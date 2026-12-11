-- Each property owns one permanent QR code string. A QR row always uses it,
-- so deleting a QR and generating it again gives the same code and old prints keep working.
alter table public.properties add column qr_code text unique;
update public.properties p set qr_code = q.code from public.qr_codes q where q.property_id = p.id;
update public.properties set qr_code = lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)) where qr_code is null;
alter table public.properties alter column qr_code set default lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
alter table public.properties alter column qr_code set not null;

create or replace function public.keep_property_qr_code() returns trigger
language plpgsql as $$
begin
  new.qr_code := old.qr_code;  -- never changes once assigned
  return new;
end $$;
create trigger trg_keep_qr_code before update on public.properties for each row execute function public.keep_property_qr_code();

create or replace function public.qr_use_property_code() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    select qr_code into new.code from properties where id = new.property_id;
  else
    new.code := old.code;
  end if;
  return new;
end $$;
create trigger trg_qr_code before insert or update on public.qr_codes for each row execute function public.qr_use_property_code();

-- Deactivate / reactivate: owner and the property's admins. Delete stays owner-only (qr_write policy).
create or replace function public.set_qr_status(p_qr uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select property_id into pid from qr_codes where id = p_qr;
  if pid is null then raise exception 'QR code not found'; end if;
  if not public.can_admin_property(pid) then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if p_status not in ('active', 'inactive') then raise exception 'Invalid status'; end if;
  update qr_codes set status = p_status where id = p_qr;
end $$;
revoke all on function public.set_qr_status(uuid, text) from public, anon;
grant execute on function public.set_qr_status(uuid, text) to authenticated;
