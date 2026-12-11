-- Room-wise QR codes are gone (one QR per property), so drop the room column.
drop function if exists public.resolve_qr(text);
alter table public.qr_codes drop column if exists room_number;

create function public.resolve_qr(p_code text)
returns table(slug text, qr_status text, property_status text)
language plpgsql security definer set search_path = public as $$
declare q record;
begin
  select qc.id, qc.property_id, qc.status, p.slug, p.status as pstatus into q
  from qr_codes qc join properties p on p.id = qc.property_id where qc.code = lower(p_code);
  if not found then return; end if;
  if q.status = 'active' and q.pstatus = 'active' then
    insert into qr_scans(qr_id, property_id) values (q.id, q.property_id);
  end if;
  return query select q.slug, q.status, q.pstatus;
end $$;
grant execute on function public.resolve_qr(text) to anon, authenticated;
