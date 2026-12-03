-- Controlled receivable charge voids and billing-plan lifecycle.
-- Issued amounts are immutable; voiding is allowed only before any receipt allocation exists.
-- Contract changes are append-only in billing_plan_changes and never rewrite issued charges.

create table public.receivable_charge_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  receivable_charge_id uuid not null,
  event_type text not null check (event_type in ('voided')),
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  reason text not null check (length(trim(reason)) between 10 and 500),
  previous_status text not null,
  new_status text not null,
  occurred_at timestamptz not null default now(),
  unique (school_id,id),
  foreign key (school_id,receivable_charge_id)
    references public.receivable_charges(school_id,id) on delete restrict
);

create index receivable_charge_events_history_idx
  on public.receivable_charge_events(school_id,receivable_charge_id,occurred_at desc);

alter table public.receivable_charge_events enable row level security;
create policy receivable_charge_events_finance_read
  on public.receivable_charge_events
  for select to authenticated
  using (private.has_school_role(school_id,array['school_admin','finance']));

revoke all on public.receivable_charge_events from public,anon,authenticated;
grant select on public.receivable_charge_events to authenticated;

create trigger receivable_charge_events_append_only
  before update or delete on public.receivable_charge_events
  for each row execute function private.prevent_append_only_mutation();

-- Contract history is immutable. Corrections are new events, not rewrites.
drop trigger if exists billing_plan_changes_append_only on public.billing_plan_changes;
create trigger billing_plan_changes_append_only
  before update or delete on public.billing_plan_changes
  for each row execute function private.prevent_append_only_mutation();

create or replace function private.void_school_receivable_charge(
  p_school_id uuid,
  p_charge_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_charge public.receivable_charges%rowtype;
  v_reason text := nullif(btrim(p_reason),'');
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','finance']) then
    raise exception 'Only Finance or school management may void receivable charges'
      using errcode='42501';
  end if;
  if p_charge_id is null or v_reason is null
     or length(v_reason)<10 or length(v_reason)>500 then
    raise exception 'A charge and a reason between 10 and 500 characters are required'
      using errcode='22023';
  end if;

  -- This lock serializes voiding with payment recording, which locks the same charge.
  select * into v_charge
  from public.receivable_charges
  where school_id=p_school_id and id=p_charge_id
  for update;

  if not found then
    raise exception 'Receivable charge not found in this school'
      using errcode='P0002';
  end if;
  if v_charge.status not in ('issued','partially_paid','overdue') then
    raise exception 'Only an issued, unpaid receivable charge can be voided'
      using errcode='22023';
  end if;
  if exists (
    select 1
    from public.payment_allocations a
    where a.school_id=p_school_id and a.receivable_charge_id=p_charge_id
  ) then
    raise exception 'A charge with any receipt allocation cannot be voided; preserve the receipt and use the reversal workflow'
      using errcode='23514';
  end if;

  update public.receivable_charges
  set status='void',voided_at=now(),void_reason=v_reason
  where school_id=p_school_id and id=p_charge_id;

  insert into public.receivable_charge_events(
    school_id,receivable_charge_id,event_type,actor_user_id,reason,previous_status,new_status
  ) values (
    p_school_id,p_charge_id,'voided',v_actor,v_reason,v_charge.status,'void'
  );

  return p_charge_id;
end;
$$;

create or replace function public.void_school_receivable_charge(
  p_school_id uuid,p_charge_id uuid,p_reason text
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.void_school_receivable_charge(p_school_id,p_charge_id,p_reason);
$$;

create or replace function private.change_school_billing_plan_status(
  p_school_id uuid,
  p_billing_plan_id uuid,
  p_action text,
  p_effective_on date default null,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_plan public.billing_plans%rowtype;
  v_student public.students%rowtype;
  v_reason text := nullif(btrim(p_reason),'');
  v_next_status text;
  v_next_ends_on date;
  v_effective_on date;
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin']) then
    raise exception 'Only school management may change billing-plan status'
      using errcode='42501';
  end if;
  if p_billing_plan_id is null
     or p_action not in ('suspend','resume','end')
     or v_reason is null or length(v_reason)<10 or length(v_reason)>500 then
    raise exception 'A valid contract action and a reason between 10 and 500 characters are required'
      using errcode='22023';
  end if;

  -- Keep the lock order aligned with approval and student departure: plan, then student.
  select * into v_plan
  from public.billing_plans
  where school_id=p_school_id and id=p_billing_plan_id
  for update;

  if not found then
    raise exception 'Billing plan not found in this school'
      using errcode='P0002';
  end if;

  v_next_status := v_plan.status;
  v_next_ends_on := v_plan.ends_on;

  if p_action='suspend' then
    if v_plan.status<>'active' then
      raise exception 'Only an active contract can be suspended'
        using errcode='22023';
    end if;
    v_next_status := 'suspended';
    v_effective_on := current_date;

  elsif p_action='resume' then
    if v_plan.status<>'suspended' then
      raise exception 'Only a suspended contract can be resumed'
        using errcode='22023';
    end if;

    select * into v_student
    from public.students
    where school_id=p_school_id and id=v_plan.student_id
    for update;

    if not found or v_student.record_status<>'active' then
      raise exception 'A contract can only be resumed for an active student'
        using errcode='23503';
    end if;

    if v_plan.billing_frequency='monthly' and exists (
      select 1
      from public.billing_plans other
      where other.school_id=p_school_id
        and other.student_id=v_plan.student_id
        and other.id<>v_plan.id
        and other.status='active'
        and other.billing_frequency='monthly'
    ) then
      raise exception 'Another active monthly contract already exists for this student'
        using errcode='23505';
    end if;

    v_next_status := 'active';
    -- Never resume a monthly contract mid-competence: resume on the next full
    -- billing month, except when the operator resumes on day one itself.
    v_effective_on := case
      when extract(day from current_date)=1 then current_date
      else (date_trunc('month',current_date)+interval '1 month')::date
    end;

  else
    if v_plan.status not in ('active','suspended') then
      raise exception 'Only an active or suspended contract can be ended'
        using errcode='22023';
    end if;
    if p_effective_on is null
       or extract(day from p_effective_on)<>1
       or p_effective_on < (date_trunc('month',current_date)+interval '1 month')::date
       or p_effective_on <= v_plan.starts_on then
      raise exception 'Contract end must begin on the first day of a future billing month after the contract starts'
        using errcode='22023';
    end if;

    v_effective_on := p_effective_on;
    v_next_ends_on := p_effective_on - 1;
    if v_plan.ends_on is not null then
      v_next_ends_on := least(v_plan.ends_on,v_next_ends_on);
    end if;
    if v_next_ends_on < v_plan.starts_on then
      raise exception 'The effective end date precedes the contract start'
        using errcode='22023';
    end if;
    v_next_status := 'ended';
  end if;

  update public.billing_plans
  set status=v_next_status,ends_on=v_next_ends_on
  where school_id=p_school_id and id=p_billing_plan_id;

  if not found then
    raise exception 'Billing plan changed while applying the requested action'
      using errcode='40001';
  end if;

  insert into public.billing_plan_changes(
    school_id,billing_plan_id,changed_by,change_reason,previous_values,new_values
  ) values (
    p_school_id,v_plan.id,v_actor,'lifecycle:'||p_action,
    jsonb_build_object(
      'status',v_plan.status,
      'ends_on',v_plan.ends_on
    ),
    jsonb_build_object(
      'action',p_action,
      'status',v_next_status,
      'ends_on',v_next_ends_on,
      'effective_on',v_effective_on,
      'reason',v_reason
    )
  );

  return v_plan.id;
end;
$$;

create or replace function public.change_school_billing_plan_status(
  p_school_id uuid,
  p_billing_plan_id uuid,
  p_action text,
  p_effective_on date default null,
  p_reason text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.change_school_billing_plan_status(
    p_school_id,p_billing_plan_id,p_action,p_effective_on,p_reason
  );
$$;

revoke all on function private.void_school_receivable_charge(uuid,uuid,text) from public,anon,authenticated;
revoke all on function private.change_school_billing_plan_status(uuid,uuid,text,date,text) from public,anon,authenticated;
grant execute on function private.void_school_receivable_charge(uuid,uuid,text) to authenticated;
grant execute on function private.change_school_billing_plan_status(uuid,uuid,text,date,text) to authenticated;

revoke all on function public.void_school_receivable_charge(uuid,uuid,text) from public,anon;
revoke all on function public.change_school_billing_plan_status(uuid,uuid,text,date,text) from public,anon;
grant execute on function public.void_school_receivable_charge(uuid,uuid,text) to authenticated;
grant execute on function public.change_school_billing_plan_status(uuid,uuid,text,date,text) to authenticated;

comment on function public.void_school_receivable_charge(uuid,uuid,text) is
  'Voids an unpaid issued charge with a reason and append-only event. Any receipt allocation blocks voiding.';
comment on function public.change_school_billing_plan_status(uuid,uuid,text,date,text) is
  'Direction-only suspend/resume/end workflow. Ends apply from a future first-of-month competence; issued charges remain unchanged.';

-- Enrich the Finance read model with historical allocation presence.
-- Net amountPaid can return to zero after a refund; this flag is intentionally based
-- on the immutable allocation ledger so the UI never offers a forbidden void.
create or replace function public.get_school_finance_overview(p_school_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  v_result := private.get_school_finance_overview(p_school_id);

  select jsonb_set(
    v_result,
    '{receivableCharges}',
    coalesce(
      jsonb_agg(
        charge.value || jsonb_build_object(
          'hasPaymentHistory',
          exists (
            select 1
            from public.payment_allocations a
            where a.school_id=p_school_id
              and a.receivable_charge_id=(charge.value->>'id')::uuid
          )
        )
        order by charge.ordinality
      ),
      '[]'::jsonb
    )
  )
  into v_result
  from jsonb_array_elements(coalesce(v_result->'receivableCharges','[]'::jsonb))
    with ordinality as charge(value,ordinality);

  return v_result;
end;
$$;

revoke all on function public.get_school_finance_overview(uuid) from public,anon;
grant execute on function public.get_school_finance_overview(uuid) to authenticated;

comment on function public.get_school_finance_overview(uuid) is
  'Finance read model also marks historical payment allocations so the void UI remains consistent after full refunds.';
-- A resumed contract must not backfill a partial/suspended competence.
-- Its latest immutable lifecycle:resume event defines the first competence that
-- may be issued after a pause.
create or replace function private.generate_school_monthly_charges(
  p_school_id uuid,
  p_competence date
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_plan public.billing_plans%rowtype;
  v_student_status text;
  v_month date;
  v_next_month date;
  v_due_on date;
  v_reference text;
  v_created integer := 0;
  v_category_id uuid;
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','finance']) then
    raise exception 'Only Finance or school management may generate monthly charges'
      using errcode='42501';
  end if;
  if p_competence is null or extract(day from p_competence)<>1 then
    raise exception 'Competence must be the first day of a month'
      using errcode='22023';
  end if;

  v_month := p_competence;
  v_next_month := (p_competence+interval '1 month')::date;

  select c.id into v_category_id
  from public.finance_categories c
  where c.school_id=p_school_id and c.code='tuition'
    and c.category_type='revenue' and c.is_active
  limit 1;

  for v_plan in
    select bp.*
    from public.billing_plans bp
    where bp.school_id=p_school_id
      and bp.status='active'
      and bp.billing_frequency='monthly'
      and bp.starts_on<v_next_month
      and (bp.ends_on is null or bp.ends_on>=v_month)
      and coalesce((
        select max((change.new_values->>'effective_on')::date)
        from public.billing_plan_changes change
        where change.school_id=bp.school_id
          and change.billing_plan_id=bp.id
          and change.change_reason='lifecycle:resume'
      ),bp.starts_on)<=v_month
    order by bp.id
    for update
  loop
    select s.record_status into v_student_status
    from public.students s
    where s.school_id=p_school_id and s.id=v_plan.student_id
    for key share;

    if not found or v_student_status<>'active' then
      continue;
    end if;

    v_due_on := make_date(
      extract(year from v_month)::integer,
      extract(month from v_month)::integer,
      least(v_plan.due_day,extract(day from (v_next_month-1))::integer)
    );
    v_reference := 'MENS-'||to_char(v_month,'YYYYMM')||'-'||replace(left(v_plan.id::text,8),'-','');

    insert into public.receivable_charges(
      school_id,student_id,billing_plan_id,category_id,reference_code,competence,
      description,charge_type,gross_amount,discount_amount,fee_amount,due_on,
      status,issued_at,created_by
    ) values (
      p_school_id,v_plan.student_id,v_plan.id,v_category_id,v_reference,v_month,
      v_plan.description,'tuition',v_plan.monthly_amount,v_plan.discount_amount,0,
      v_due_on,'issued',now(),v_actor
    )
    on conflict (school_id,reference_code) do nothing;

    if found then
      v_created := v_created+1;
    end if;
  end loop;

  return v_created;
end;
$$;