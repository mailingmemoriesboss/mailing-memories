-- Review only. Rehearse on isolated order storage first.
alter table public.orders
  add column if not exists certified_mail boolean not null default false,
  add column if not exists certified_tracking_number text
    check (certified_tracking_number is null or
      (certified_mail and certified_tracking_number ~ '^[0-9]{20,22}$'));
