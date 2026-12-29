-- Atomic Admin wallet adjustment with required reason and audit metadata.
create or replace function public.admin_adjust_wallet_balance(p_user_id uuid,p_new_balance bigint,p_reason text,p_admin_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_old_balance bigint; v_delta bigint; v_reference text;
begin
 if p_user_id is null or p_admin_user_id is null then raise exception 'Missing user or admin id'; end if;
 if p_new_balance is null or p_new_balance < 0 or p_new_balance > 2147483647 then raise exception 'Invalid balance'; end if;
 if p_reason is null or length(pg_catalog.btrim(p_reason)) < 5 or length(pg_catalog.btrim(p_reason)) > 500 then raise exception 'Reason must be between 5 and 500 characters'; end if;
 if not exists(select 1 from public.profiles where id=p_user_id) then raise exception 'Customer not found'; end if;
 if not exists(select 1 from public.profiles where id=p_admin_user_id and role='admin') then raise exception 'Admin not authorized'; end if;
 insert into public.wallets(user_id,balance) values(p_user_id,0) on conflict(user_id) do nothing;
 select balance into v_old_balance from public.wallets where user_id=p_user_id for update;
 v_delta:=p_new_balance-v_old_balance;
 if v_delta=0 then raise exception 'Balance is unchanged'; end if;
 update public.wallets set balance=p_new_balance,updated_at=pg_catalog.now() where user_id=p_user_id;
 v_reference:='admin:'||pg_catalog.gen_random_uuid()::text;
 insert into public.wallet_transactions(user_id,amount,transaction_type,reference,metadata)
 values(p_user_id,v_delta,'adjustment',v_reference,pg_catalog.jsonb_build_object('reason',pg_catalog.btrim(p_reason),'admin_user_id',p_admin_user_id,'old_balance',v_old_balance,'new_balance',p_new_balance));
 return pg_catalog.jsonb_build_object('success',true,'user_id',p_user_id,'old_balance',v_old_balance,'new_balance',p_new_balance,'delta',v_delta,'reference',v_reference);
end; $$;
revoke all on function public.admin_adjust_wallet_balance(uuid,bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.admin_adjust_wallet_balance(uuid,bigint,text,uuid) to service_role;
