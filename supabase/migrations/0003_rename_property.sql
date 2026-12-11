-- Any staff member of a property (owner, property admin, reception) may rename it (only the name; slug/status stay owner-only).
create or replace function public.rename_property(p_property uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare n text := btrim(p_name);
begin
  if not public.can_access_property(p_property) then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if n = '' or length(n) > 120 then
    raise exception 'Name must be 1-120 characters';
  end if;
  update properties set name = n where id = p_property;
end $$;
revoke all on function public.rename_property(uuid, text) from public, anon;
grant execute on function public.rename_property(uuid, text) to authenticated;
