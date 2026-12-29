-- Keep one pending deposit order for each customer, exact amount, and permanent transfer code.
-- Older duplicate pending rows cannot be paid independently because SePay resolves by this same code + amount.
with ranked as (
  select id,
         row_number() over (
           partition by user_id, amount, transfer_code
           order by created_at asc, id asc
         ) as rn
  from public.deposit_orders
  where status = 'pending'
)
update public.deposit_orders as d
set status = 'cancelled'
from ranked as r
where d.id = r.id
  and r.rn > 1;

create unique index if not exists deposit_orders_one_pending_per_user_amount_code_idx
  on public.deposit_orders (user_id, amount, transfer_code)
  where status = 'pending';
