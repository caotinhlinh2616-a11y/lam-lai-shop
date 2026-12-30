drop index if exists public.deposit_orders_one_pending_per_user_amount_code_idx;
create unique index if not exists deposit_orders_one_pending_per_user_amount_idx
  on public.deposit_orders (user_id, amount)
  where status = 'pending';
