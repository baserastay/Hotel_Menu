-- One QR code per property; no room-wise QR codes.
update public.qr_codes set room_number = null where room_number is not null;
alter table public.qr_codes add constraint qr_codes_no_room check (room_number is null);
drop index if exists public.qr_room_uniq;
create unique index qr_one_per_property on public.qr_codes(property_id);
