-- Finance state changes are transactional database operations, not client-side field updates.
-- Private SECURITY DEFINER implementations run with a fixed search_path and explicit auth.uid()
-- authorization. Public RPC wrappers remain SECURITY INVOKER and are granted only to authenticated.

create or replace function private.issue_school_receivable_charge(
  p_school_id uuid,
  p_charge_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_charge public.receivable_charges%rowtype;
begin
  if (select auth.uid()) is null
    or not private.has_school_role(p_school_id,array['school_admin','finance']) then
    raise exception 'Not authorized to issue school charges' using errcode='42501';
  end if;

  select * into v_charge
  from public.receivable_charges
  where school_id=p_school_id and id=p_charge_id
  for update;

  if not found then
    raise exception 'Receivable charge not found' using errcode='P0002';
  end if;
  if v_charge.status <> 'draft' or v_charge.issued_at is not null then
    raise exception 'Only a draft charge can be issued' using errcode='22023';
  end if;

  update public.receivable_charges
  set status='issued', issued_at=now()
  where school_id=p_school_id and id=p_charge_id;

  return p_charge_id;
end;
$$;

create or replace function private.approve_school_payable(
  p_school_id uuid,
  p_payable_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payable public.payables%rowtype;
begin
  if (select auth.uid()) is null
    or not private.has_school_role(p_school_id,array['school_admin']) then
    raise exception 'Only school management may approve a payable' using errcode='42501';
  end if;

  select * into v_payable
  from public.payables
  where school_id=p_school_id and id=p_payable_id
  for update;

  if not found then
    raise exception 'Payable not found' using errcode='P0002';
  end if;
  if v_payable.status <> 'draft' or v_payable.approved_at is not null then
    raise exception 'Only a draft payable can be approved' using errcode='22023';
  end if;

  update public.payables
  set status='approved', approved_by=(select auth.uid()), approved_at=now()
  where school_id=p_school_id and id=p_payable_id;

  return p_payable_id;
end;
$$;

create or replace function private.confirm_school_payment(
  p_school_id uuid,
  p_payment_id uuid,
  p_cash_account_id uuid,
  p_allocations jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_charge public.receivable_charges%rowtype;
  v_item jsonb;
  v_charge_id uuid;
  v_amount numeric(12,2);
  v_paid numeric(12,2);
  v_balance numeric(12,2);
  v_allocated numeric(12,2) := 0;
begin
  if (select auth.uid()) is null
    or not private.has_school_role(p_school_id,array['school_admin','finance']) then
    raise exception 'Not authorized to confirm school payments' using errcode='42501';
  end if;
  if jsonb_typeof(p_allocations) <> 'array'
    or jsonb_array_length(p_allocations) < 1
    or jsonb_array_length(p_allocations) > 25 then
    raise exception 'Payment allocations must be an array with 1 to 25 entries' using errcode='22023';
  end if;
  if not exists (
    select 1 from public.cash_accounts a
    where a.school_id=p_school_id and a.id=p_cash_account_id and a.is_active
  ) then
    raise exception 'Active cash account not found in this school' using errcode='23503';
  end if;

  select * into v_payment
  from public.payments
  where school_id=p_school_id and id=p_payment_id
  for update;

  if not found then
    raise exception 'Payment not found' using errcode='P0002';
  end if;
  if v_payment.status <> 'pending' or v_payment.confirmed_at is not null then
    raise exception 'Only a pending payment can be confirmed' using errcode='22023';
  end if;

  -- Lock charges in deterministic UUID order to minimize competing-payment deadlocks.
  for v_item in
    select value
    from jsonb_array_elements(p_allocations)
    order by (value->>'charge_id')::uuid
  loop
    if jsonb_typeof(v_item) <> 'object'
      or not (v_item ? 'charge_id')
      or not (v_item ? 'amount')
      or (select count(*) from jsonb_object_keys(v_item)) <> 2 then
      raise exception 'Each allocation must contain only charge_id and amount' using errcode='22023';
    end if;

    v_charge_id := (v_item->>'charge_id')::uuid;
    v_amount := (v_item->>'amount')::numeric(12,2);
    if v_amount <= 0 then
      raise exception 'Allocation amount must be greater than zero' using errcode='22023';
    end if;

    select * into v_charge
    from public.receivable_charges
    where school_id=p_school_id and id=v_charge_id
    for update;

    if not found then
      raise exception 'Charge % not found in this school',v_charge_id using errcode='P0002';
    end if;
    if v_charge.status not in ('issued','partially_paid','overdue') then
      raise exception 'Charge % is not eligible for payment',v_charge_id using errcode='22023';
    end if;

    select coalesce(sum(a.amount-coalesce(r.reversed_amount,0)),0)
    into v_paid
    from public.payment_allocations a
    join public.payments p
      on p.school_id=a.school_id and p.id=a.payment_id and p.status='confirmed'
    left join lateral (
      select sum(pr.amount) as reversed_amount
      from public.payment_reversals pr
      where pr.school_id=a.school_id
        and pr.payment_allocation_id=a.id
        and pr.status='confirmed'
    ) r on true
    where a.school_id=p_school_id and a.receivable_charge_id=v_charge_id;

    v_balance := v_charge.gross_amount-v_charge.discount_amount+v_charge.fee_amount-v_paid;
    if v_balance <= 0 or v_amount > v_balance then
      raise exception 'Allocation exceeds the available charge balance for %',v_charge_id
        using errcode='22003';
    end if;

    insert into public.payment_allocations(
      school_id,payment_id,receivable_charge_id,amount,allocated_by
    ) values (
      p_school_id,p_payment_id,v_charge_id,v_amount,(select auth.uid())
    );

    v_allocated := v_allocated + v_amount;
  end loop;

  if v_allocated <> v_payment.amount then
    raise exception 'Allocation total (%) must equal payment amount (%)',v_allocated,v_payment.amount
      using errcode='22023';
  end if;

  update public.payments
  set status='confirmed',
      paid_at=coalesce(paid_at,now()),
      confirmed_at=now(),
      confirmed_by=(select auth.uid())
  where school_id=p_school_id and id=p_payment_id;

  insert into public.cash_transactions(
    school_id,cash_account_id,direction,amount,occurred_at,description,
    source_type,source_id,created_by
  ) values (
    p_school_id,p_cash_account_id,'inflow',v_payment.amount,
    coalesce(v_payment.paid_at,now()),
    'Recebimento ' || v_payment.receipt_number,
    'payment',p_payment_id,(select auth.uid())
  );

  return p_payment_id;
end;
$$;

create or replace function private.settle_school_payable(
  p_school_id uuid,
  p_payable_id uuid,
  p_amount numeric,
  p_paid_at timestamptz,
  p_method text,
  p_cash_account_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payable public.payables%rowtype;
  v_paid numeric(12,2);
  v_balance numeric(12,2);
  v_payment_id uuid;
  v_new_total numeric(12,2);
begin
  if (select auth.uid()) is null
    or not private.has_school_role(p_school_id,array['school_admin','finance']) then
    raise exception 'Not authorized to settle school payables' using errcode='42501';
  end if;
  if p_amount is null or p_amount <= 0 or p_paid_at is null then
    raise exception 'Payment amount and date are required' using errcode='22023';
  end if;
  if not exists (
    select 1 from public.cash_accounts a
    where a.school_id=p_school_id and a.id=p_cash_account_id and a.is_active
  ) then
    raise exception 'Active cash account not found in this school' using errcode='23503';
  end if;

  select * into v_payable
  from public.payables
  where school_id=p_school_id and id=p_payable_id
  for update;

  if not found then
    raise exception 'Payable not found' using errcode='P0002';
  end if;
  if v_payable.status not in ('approved','partially_paid','overdue') then
    raise exception 'Payable must be approved before settlement' using errcode='22023';
  end if;

  select coalesce(sum(amount),0) into v_paid
  from public.payable_payments
  where school_id=p_school_id and payable_id=p_payable_id and status='confirmed';

  v_balance := v_payable.amount-v_paid;
  if v_balance <= 0 or p_amount > v_balance then
    raise exception 'Payment exceeds the payable balance' using errcode='22003';
  end if;

  insert into public.payable_payments(
    school_id,payable_id,amount,paid_at,payment_method,status,paid_by
  ) values (
    p_school_id,p_payable_id,p_amount,p_paid_at,p_method,'confirmed',(select auth.uid())
  ) returning id into v_payment_id;

  v_new_total := v_paid+p_amount;
  update public.payables
  set status=case when v_new_total >= amount then 'paid' else 'partially_paid' end
  where school_id=p_school_id and id=p_payable_id;

  insert into public.cash_transactions(
    school_id,cash_account_id,direction,amount,occurred_at,description,
    source_type,source_id,created_by
  ) values (
    p_school_id,p_cash_account_id,'outflow',p_amount,p_paid_at,
    'Pagamento: ' || v_payable.description,
    'payable_payment',v_payment_id,(select auth.uid())
  );

  return v_payment_id;
end;
$$;

revoke all on function private.issue_school_receivable_charge(uuid,uuid) from public,anon,authenticated;
revoke all on function private.approve_school_payable(uuid,uuid) from public,anon,authenticated;
revoke all on function private.confirm_school_payment(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
revoke all on function private.settle_school_payable(uuid,uuid,numeric,timestamptz,text,uuid) from public,anon,authenticated;
grant execute on function private.issue_school_receivable_charge(uuid,uuid) to authenticated;
grant execute on function private.approve_school_payable(uuid,uuid) to authenticated;
grant execute on function private.confirm_school_payment(uuid,uuid,uuid,jsonb) to authenticated;
grant execute on function private.settle_school_payable(uuid,uuid,numeric,timestamptz,text,uuid) to authenticated;

create or replace function public.issue_school_receivable_charge(p_school_id uuid,p_charge_id uuid)
returns uuid language sql security invoker set search_path=''
as $$ select private.issue_school_receivable_charge(p_school_id,p_charge_id); $$;
create or replace function public.approve_school_payable(p_school_id uuid,p_payable_id uuid)
returns uuid language sql security invoker set search_path=''
as $$ select private.approve_school_payable(p_school_id,p_payable_id); $$;
create or replace function public.confirm_school_payment(p_school_id uuid,p_payment_id uuid,p_cash_account_id uuid,p_allocations jsonb)
returns uuid language sql security invoker set search_path=''
as $$ select private.confirm_school_payment(p_school_id,p_payment_id,p_cash_account_id,p_allocations); $$;
create or replace function public.settle_school_payable(p_school_id uuid,p_payable_id uuid,p_amount numeric,p_paid_at timestamptz,p_method text,p_cash_account_id uuid)
returns uuid language sql security invoker set search_path=''
as $$ select private.settle_school_payable(p_school_id,p_payable_id,p_amount,p_paid_at,p_method,p_cash_account_id); $$;

revoke all on function public.issue_school_receivable_charge(uuid,uuid) from public,anon;
revoke all on function public.approve_school_payable(uuid,uuid) from public,anon;
revoke all on function public.confirm_school_payment(uuid,uuid,uuid,jsonb) from public,anon;
revoke all on function public.settle_school_payable(uuid,uuid,numeric,timestamptz,text,uuid) from public,anon;
grant execute on function public.issue_school_receivable_charge(uuid,uuid) to authenticated;
grant execute on function public.approve_school_payable(uuid,uuid) to authenticated;
grant execute on function public.confirm_school_payment(uuid,uuid,uuid,jsonb) to authenticated;
grant execute on function public.settle_school_payable(uuid,uuid,numeric,timestamptz,text,uuid) to authenticated;

comment on function public.confirm_school_payment(uuid,uuid,uuid,jsonb) is
  'Atomically allocates a pending school payment across charges, confirms it, and writes one inflow cash-ledger record.';
comment on function public.settle_school_payable(uuid,uuid,numeric,timestamptz,text,uuid) is
  'Atomically validates a payable balance, records settlement, updates status and writes one outflow cash-ledger record.';
