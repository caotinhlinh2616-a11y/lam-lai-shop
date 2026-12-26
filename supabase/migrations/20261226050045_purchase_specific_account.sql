-- Atomic purchase of the exact inventory account selected by the customer.
-- Only the trusted backend service_role may execute this function.
create or replace function public.purchase_specific_account(
  p_user_id uuid,
  p_product_id uuid,
  p_account_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_product public.products%rowtype;
  v_account public.product_secrets%rowtype;
  v_balance bigint;
  v_price bigint;
  v_order public.orders%rowtype;
begin
  if p_user_id is null or p_product_id is null or p_account_id is null then
    raise exception 'Invalid purchase request';
  end if;

  select * into v_product
  from public.products
  where id = p_product_id and active = true
  for share;
  if not found then
    raise exception 'Product unavailable';
  end if;

  select * into v_account
  from public.product_secrets
  where id = p_account_id
    and product_id = p_product_id
    and status = 'available'
    and is_hidden = false
  for update;
  if not found then
    raise exception 'Account unavailable';
  end if;

  v_price := coalesce(v_account.sale_price, v_product.price);

  update public.wallets
  set balance = balance - v_price,
      updated_at = pg_catalog.now()
  where user_id = p_user_id
    and balance >= v_price
  returning balance into v_balance;
  if not found then
    raise exception 'Insufficient wallet balance';
  end if;

  update public.product_secrets
  set status = 'sold'
  where id = p_account_id
    and status = 'available'
    and is_hidden = false;
  if not found then
    raise exception 'Account unavailable';
  end if;

  insert into public.orders (
    user_id, product_id, product_secret_id, product_name, amount, status
  )
  values (
    p_user_id, p_product_id, p_account_id, v_product.name, v_price, 'delivered'
  )
  returning * into v_order;

  insert into public.wallet_transactions (
    user_id, amount, transaction_type, reference, metadata
  )
  values (
    p_user_id,
    -v_price,
    'purchase',
    'order:' || v_order.id::text,
    pg_catalog.jsonb_build_object(
      'product_id', p_product_id,
      'product_name', v_product.name,
      'account_id', p_account_id
    )
  );

  return pg_catalog.jsonb_build_object(
    'success', true,
    'id', v_order.id,
    'order_id', v_order.id,
    'product_id', v_order.product_id,
    'product_secret_id', v_order.product_secret_id,
    'product_name', v_order.product_name,
    'amount', v_order.amount,
    'status', v_order.status,
    'created_at', v_order.created_at,
    'game_username', v_account.game_username,
    'game_password', v_account.game_password,
    'balance', v_balance
  );
end;
$$;

revoke all on function public.purchase_specific_account(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.purchase_specific_account(uuid, uuid, uuid)
  to service_role;
