-- Payment reversals use immutable request/decision records.
-- The original receipt and its allocation remain preserved; approved refunds append a cash outflow.

alter table public.payment_reversals
  add column approved_request_id uuid;

alter table public.payment_reversals
  add constraint payment_reversals_approved_request_fk
    foreign key (school_id,approved_request_id)
    references public.payment_reversals(school_id,id)
    on delete restrict,
  add constraint payment_reversals_approved_request_status_check
    check (
      approved_request_id is null
      or (status='confirmed' and confirmed_by is not null and confirmed_at is not null)
    );

create unique index payment_reversals_approved_request_unique
  on public.payment_reversals(school_id,approved_request_id)
  where approved_request_id is not null;

create table public.payment_reversal_decisions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  reversal_request_id uuid not null,
  decision text not null check (decision in ('approved','rejected')),
  decision_reason text not null check (length(trim(decision_reason)) between 5 and 500),
  confirmed_reversal_id uuid,
  cash_account_id uuid,
  decided_by uuid not null references auth.users(id) on delete restrict,
  decided_at timestamptz not null default now(),
  unique (school_id,id),
  unique (school_id,reversal_request_id),
  foreign key (school_id,reversal_request_id)
    references public.payment_reversals(school_id,id) on delete restrict,
  foreign key (school_id,confirmed_reversal_id)
    references public.payment_reversals(school_id,id) on delete restrict,
  foreign key (school_id,cash_account_id)
    references public.cash_accounts(school_id,id) on delete restrict,
  check (
    (decision='approved' and confirmed_reversal_id is not null and cash_account_id is not null)
    or
    (decision='rejected' and confirmed_reversal_id is null and cash_account_id is null)
  )
);

alter table public.payment_reversal_decisions enable row level security;

revoke all on public.payment_reversal_decisions from public,anon,authenticated;
grant select on public.payment_reversal_decisions to authenticated;

create policy payment_reversal_decisions_finance_read
on public.payment_reversal_decisions
for select to authenticated
using (private.has_school_role(school_id,array['school_admin','finance']));

create trigger payment_reversal_decisions_append_only
before update or delete on public.payment_reversal_decisions
for each row execute function private.prevent_append_only_mutation();

-- Finance may request a reversal, reserving the allocation amount immediately.
-- Concurrent requests for one allocation are serialized on the allocation row.
create or replace function private.request_school_payment_reversal(
  p_school_id uuid,
  p_payment_allocation_id uuid,
  p_amount numeric,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_allocation public.payment_allocations%rowtype;
  v_payment public.payments%rowtype;
  v_confirmed numeric(12,2);
  v_pending numeric(12,2);
  v_available numeric(12,2);
  v_reason text := nullif(btrim(p_reason),'');
  v_request_id uuid;
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','finance']) then
    raise exception 'Only Finance or school management may request payment reversals'
      using errcode='42501';
  end if;
  if p_amount is null or p_amount<=0 or p_amount>9999999999
     or v_reason is null or length(v_reason)<5 or length(v_reason)>500 then
    raise exception 'Reversal amount and a reason between 5 and 500 characters are required'
      using errcode='22023';
  end if;

  select * into v_allocation
  from public.payment_allocations
  where school_id=p_school_id and id=p_payment_allocation_id
  for update;

  if not found then
    raise exception 'Payment allocation not found in this school'
      using errcode='P0002';
  end if;

  select * into v_payment
  from public.payments
  where school_id=p_school_id and id=v_allocation.payment_id
  for key share;

  if not found or v_payment.status<>'confirmed' then
    raise exception 'Only confirmed receipts can be reversed'
      using errcode='22023';
  end if;

  select coalesce(sum(r.amount),0)::numeric(12,2)
  into v_confirmed
  from public.payment_reversals r
  where r.school_id=p_school_id
    and r.payment_allocation_id=p_payment_allocation_id
    and r.status='confirmed';

  select coalesce(sum(r.amount),0)::numeric(12,2)
  into v_pending
  from public.payment_reversals r
  where r.school_id=p_school_id
    and r.payment_allocation_id=p_payment_allocation_id
    and r.status='requested'
    and not exists (
      select 1 from public.payment_reversal_decisions d
      where d.school_id=r.school_id and d.reversal_request_id=r.id
    );

  v_available := v_allocation.amount-v_confirmed-v_pending;
  if v_available<=0 or p_amount>v_available then
    raise exception 'Reversal exceeds the allocation amount still available (%)',greatest(v_available,0)
      using errcode='22003';
  end if;

  insert into public.payment_reversals(
    school_id,payment_allocation_id,amount,reason,status,requested_by
  ) values (
    p_school_id,p_payment_allocation_id,p_amount,v_reason,'requested',v_actor
  )
  returning id into v_request_id;

  return v_request_id;
end;
$$;

-- Direction decides a request made by another operator. Approved requests create
-- a second immutable confirmed row linked to the request, plus an outflow in cash.
create or replace function private.decide_school_payment_reversal(
  p_school_id uuid,
  p_reversal_request_id uuid,
  p_decision text,
  p_decision_reason text,
  p_cash_account_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_request public.payment_reversals%rowtype;
  v_allocation public.payment_allocations%rowtype;
  v_payment public.payments%rowtype;
  v_existing public.payment_reversal_decisions%rowtype;
  v_confirmed numeric(12,2);
  v_pending_other numeric(12,2);
  v_confirmed_reversal_id uuid;
  v_decision_id uuid;
  v_reason text := nullif(btrim(p_decision_reason),'');
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin']) then
    raise exception 'Only school management may decide payment reversals'
      using errcode='42501';
  end if;
  if p_reversal_request_id is null
     or p_decision not in ('approved','rejected')
     or v_reason is null or length(v_reason)<5 or length(v_reason)>500 then
    raise exception 'A valid decision and a reason between 5 and 500 characters are required'
      using errcode='22023';
  end if;

  select * into v_request
  from public.payment_reversals
  where school_id=p_school_id and id=p_reversal_request_id
  for update;

  if not found or v_request.status<>'requested' or v_request.approved_request_id is not null then
    raise exception 'A pending payment reversal request was not found'
      using errcode='P0002';
  end if;

  select * into v_existing
  from public.payment_reversal_decisions
  where school_id=p_school_id and reversal_request_id=p_reversal_request_id
  for update;

  if found then
    if v_existing.decision=p_decision
       and (
         (p_decision='rejected' and p_cash_account_id is null)
         or (p_decision='approved' and v_existing.cash_account_id=p_cash_account_id)
       ) then
      return v_existing.id;
    end if;
    raise exception 'This reversal request already has a different decision'
      using errcode='23505';
  end if;

  if v_request.requested_by=v_actor then
    raise exception 'A reversal request must be decided by a different Direction operator'
      using errcode='42501';
  end if;

  select * into v_allocation
  from public.payment_allocations
  where school_id=p_school_id and id=v_request.payment_allocation_id
  for update;

  if not found then
    raise exception 'Payment allocation not found'
      using errcode='P0002';
  end if;

  select * into v_payment
  from public.payments
  where school_id=p_school_id and id=v_allocation.payment_id
  for key share;

  if not found or v_payment.status<>'confirmed' then
    raise exception 'The original receipt is no longer eligible for reversal'
      using errcode='22023';
  end if;

  select coalesce(sum(r.amount),0)::numeric(12,2)
  into v_confirmed
  from public.payment_reversals r
  where r.school_id=p_school_id
    and r.payment_allocation_id=v_request.payment_allocation_id
    and r.status='confirmed';

  select coalesce(sum(r.amount),0)::numeric(12,2)
  into v_pending_other
  from public.payment_reversals r
  where r.school_id=p_school_id
    and r.payment_allocation_id=v_request.payment_allocation_id
    and r.status='requested'
    and r.id<>p_reversal_request_id
    and not exists (
      select 1 from public.payment_reversal_decisions d
      where d.school_id=r.school_id and d.reversal_request_id=r.id
    );

  if p_decision='approved' then
    if p_cash_account_id is null or not exists (
      select 1 from public.cash_accounts a
      where a.school_id=p_school_id and a.id=p_cash_account_id and a.is_active
    ) then
      raise exception 'An active cash account is required to record the refund'
        using errcode='23503';
    end if;

    if v_confirmed+v_pending_other+v_request.amount>v_allocation.amount then
      raise exception 'The remaining refundable amount changed; review the pending requests'
        using errcode='22003';
    end if;

    insert into public.payment_reversals(
      school_id,payment_allocation_id,amount,reason,status,
      requested_by,requested_at,confirmed_by,confirmed_at,approved_request_id
    ) values (
      p_school_id,v_request.payment_allocation_id,v_request.amount,v_request.reason,'confirmed',
      v_request.requested_by,v_request.requested_at,v_actor,now(),v_request.id
    )
    returning id into v_confirmed_reversal_id;

    insert into public.payment_reversal_decisions(
      school_id,reversal_request_id,decision,decision_reason,
      confirmed_reversal_id,cash_account_id,decided_by
    ) values (
      p_school_id,v_request.id,'approved',v_reason,
      v_confirmed_reversal_id,p_cash_account_id,v_actor
    )
    returning id into v_decision_id;

    insert into public.cash_transactions(
      school_id,cash_account_id,direction,amount,occurred_at,description,
      source_type,source_id,created_by
    ) values (
      p_school_id,p_cash_account_id,'outflow',v_request.amount,now(),
      'Estorno do recibo '||v_payment.receipt_number,
      'refund',v_confirmed_reversal_id,v_actor
    );
  else
    insert into public.payment_reversal_decisions(
      school_id,reversal_request_id,decision,decision_reason,decided_by
    ) values (
      p_school_id,v_request.id,'rejected',v_reason,v_actor
    )
    returning id into v_decision_id;
  end if;

  return v_decision_id;
end;
$$;

create or replace function private.get_school_payment_reversal_overview(p_school_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_result jsonb;
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','finance']) then
    raise exception 'Only Finance or school management may read payment reversal records'
      using errcode='42501';
  end if;

  select jsonb_build_object(
    'allocations',coalesce((
      select jsonb_agg(jsonb_build_object(
        'allocationId',x.allocation_id,'paymentId',x.payment_id,
        'receiptNumber',x.receipt_number,'studentId',x.student_id,
        'studentName',x.student_name,'chargeDescription',x.charge_description,
        'allocatedAmount',x.allocated_amount,'reversedAmount',x.reversed_amount,
        'pendingAmount',x.pending_amount,'availableAmount',x.available_amount,
        'paidAt',x.paid_at
      ) order by x.paid_at desc,x.receipt_number)
      from (
        select a.id as allocation_id,p.id as payment_id,p.receipt_number,
          c.student_id,s.full_name as student_name,c.description as charge_description,
          a.amount as allocated_amount,
          coalesce(confirmed.amount,0)::numeric(12,2) as reversed_amount,
          coalesce(pending.amount,0)::numeric(12,2) as pending_amount,
          greatest(0,a.amount-coalesce(confirmed.amount,0)-coalesce(pending.amount,0))::numeric(12,2) as available_amount,
          p.paid_at
        from public.payment_allocations a
        join public.payments p on p.school_id=a.school_id and p.id=a.payment_id and p.status='confirmed'
        join public.receivable_charges c on c.school_id=a.school_id and c.id=a.receivable_charge_id
        join public.students s on s.school_id=c.school_id and s.id=c.student_id
        left join lateral (
          select sum(r.amount) as amount
          from public.payment_reversals r
          where r.school_id=a.school_id and r.payment_allocation_id=a.id and r.status='confirmed'
        ) confirmed on true
        left join lateral (
          select sum(r.amount) as amount
          from public.payment_reversals r
          where r.school_id=a.school_id and r.payment_allocation_id=a.id and r.status='requested'
            and not exists (
              select 1 from public.payment_reversal_decisions d
              where d.school_id=r.school_id and d.reversal_request_id=r.id
            )
        ) pending on true
        where a.school_id=p_school_id
          and a.amount-coalesce(confirmed.amount,0)-coalesce(pending.amount,0)>0
        order by p.paid_at desc,p.receipt_number limit 250
      ) x
    ),'[]'::jsonb),
    'pendingRequests',coalesce((
      select jsonb_agg(jsonb_build_object(
        'requestId',x.request_id,'allocationId',x.allocation_id,
        'receiptNumber',x.receipt_number,'studentName',x.student_name,
        'chargeDescription',x.charge_description,'amount',x.amount,
        'reason',x.reason,'requestedAt',x.requested_at,'requestedBy',x.requested_by
      ) order by x.requested_at)
      from (
        select r.id as request_id,r.payment_allocation_id as allocation_id,
          p.receipt_number,s.full_name as student_name,c.description as charge_description,
          r.amount,r.reason,r.requested_at,r.requested_by
        from public.payment_reversals r
        join public.payment_allocations a on a.school_id=r.school_id and a.id=r.payment_allocation_id
        join public.payments p on p.school_id=a.school_id and p.id=a.payment_id
        join public.receivable_charges c on c.school_id=a.school_id and c.id=a.receivable_charge_id
        join public.students s on s.school_id=c.school_id and s.id=c.student_id
        where r.school_id=p_school_id and r.status='requested'
          and not exists (
            select 1 from public.payment_reversal_decisions d
            where d.school_id=r.school_id and d.reversal_request_id=r.id
          )
        order by r.requested_at limit 150
      ) x
    ),'[]'::jsonb),
    'recentDecisions',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',x.id,'requestId',x.reversal_request_id,'decision',x.decision,
        'decisionReason',x.decision_reason,'decidedAt',x.decided_at,
        'receiptNumber',x.receipt_number,'studentName',x.student_name,'amount',x.amount
      ) order by x.decided_at desc)
      from (
        select d.id,d.reversal_request_id,d.decision,d.decision_reason,d.decided_at,
          p.receipt_number,s.full_name as student_name,r.amount
        from public.payment_reversal_decisions d
        join public.payment_reversals r on r.school_id=d.school_id and r.id=d.reversal_request_id
        join public.payment_allocations a on a.school_id=r.school_id and a.id=r.payment_allocation_id
        join public.payments p on p.school_id=a.school_id and p.id=a.payment_id
        join public.receivable_charges c on c.school_id=a.school_id and c.id=a.receivable_charge_id
        join public.students s on s.school_id=c.school_id and s.id=c.student_id
        where d.school_id=p_school_id
        order by d.decided_at desc limit 100
      ) x
    ),'[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function private.request_school_payment_reversal(uuid,uuid,numeric,text) from public,anon,authenticated;
revoke all on function private.decide_school_payment_reversal(uuid,uuid,text,text,uuid) from public,anon,authenticated;
revoke all on function private.get_school_payment_reversal_overview(uuid) from public,anon,authenticated;
grant execute on function private.request_school_payment_reversal(uuid,uuid,numeric,text) to authenticated;
grant execute on function private.decide_school_payment_reversal(uuid,uuid,text,text,uuid) to authenticated;
grant execute on function private.get_school_payment_reversal_overview(uuid) to authenticated;

create or replace function public.request_school_payment_reversal(
  p_school_id uuid,p_payment_allocation_id uuid,p_amount numeric,p_reason text
)
returns uuid language sql security invoker set search_path=''
as $$ select private.request_school_payment_reversal(p_school_id,p_payment_allocation_id,p_amount,p_reason); $$;

create or replace function public.decide_school_payment_reversal(
  p_school_id uuid,p_reversal_request_id uuid,p_decision text,p_decision_reason text,p_cash_account_id uuid default null
)
returns uuid language sql security invoker set search_path=''
as $$ select private.decide_school_payment_reversal(p_school_id,p_reversal_request_id,p_decision,p_decision_reason,p_cash_account_id); $$;

create or replace function public.get_school_payment_reversal_overview(p_school_id uuid)
returns jsonb language sql security invoker set search_path=''
as $$ select private.get_school_payment_reversal_overview(p_school_id); $$;

revoke all on function public.request_school_payment_reversal(uuid,uuid,numeric,text) from public,anon;
revoke all on function public.decide_school_payment_reversal(uuid,uuid,text,text,uuid) from public,anon;
revoke all on function public.get_school_payment_reversal_overview(uuid) from public,anon;
grant execute on function public.request_school_payment_reversal(uuid,uuid,numeric,text) to authenticated;
grant execute on function public.decide_school_payment_reversal(uuid,uuid,text,text,uuid) to authenticated;
grant execute on function public.get_school_payment_reversal_overview(uuid) to authenticated;

comment on function public.request_school_payment_reversal(uuid,uuid,numeric,text) is
  'Creates an immutable, amount-reserved reversal request against a confirmed payment allocation.';
comment on function public.decide_school_payment_reversal(uuid,uuid,text,text,uuid) is
  'Requires a different Direction operator to approve or reject a pending reversal; approvals add a confirmed reversal and cash outflow atomically.';
