-- Apply to an isolated test database first. Existing cards keep NULL choices.
-- Apply before deploying the new checkout client. No RLS or grant changes.
alter table public.orders
  add column if not exists card_orientation text check (card_orientation in ('landscape', 'portrait')),
  add column if not exists card_ink_color text check (card_ink_color in ('blue', 'black'));
