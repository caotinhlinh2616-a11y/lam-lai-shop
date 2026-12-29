-- Align database deposit minimum with the customer UI and API: 2,000 VND.
-- Existing data was checked; no deposit orders or permanent deposit codes are below 2,000.
alter table public.deposit_orders
  drop constraint if exists deposit_orders_amount_check;
alter table public.deposit_orders
  add constraint deposit_orders_amount_check check (amount >= 2000);

alter table public.user_deposit_codes
  drop constraint if exists user_deposit_codes_amount_check;
alter table public.user_deposit_codes
  add constraint user_deposit_codes_amount_check check (amount >= 2000);
