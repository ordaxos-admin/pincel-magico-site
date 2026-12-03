-- Effective-dated, append-only contract term versions.
-- The billing plan keeps one canonical identity; this table stores only later versions.
-- Monthly charges resolve the version that applies to their competence and never rewrite issued receivables.

create table public.billing_plan_term_versions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  billing_plan_id uuid not null,
  effective_on date not null check (extract(day from effective_on)=1),
  description text not null check (length(btrim(description)) between 1 and 160),
  monthly_amount numeric(12,2) not null check (monthly_amount>0 and monthly_amount<=9999999999),
  discount_amount numeric(12,2) not null check (discount_amount>=0 and discount_amount<monthly_amount),
  due_day smallint not null check (due_day between 1 and 31),
  previous_description text not null,
  previous_monthly_amount numeric(12,2) not null,
  previous_discount_amount numeric(12,2) not null,
  previous_due_day smallint not null,
  reason text not null check (length(btrim(reason)) between 10 and 500),
  changed_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (school_id,id),
  unique (school_id,billing_plan_id,effective_on),
  foreign key (school_id,billing_plan_id)
    references public.billing_plans(school_id,id) on delete restrict,
  check (previous_monthly_amount>0),
  check (previous_discount_amount>=0 and previous_discount_amount<previous_monthly_amount),
  check (previous_due_day between 1 and 31)
);

create index billing_plan_term_versions_effective_idx
  on public.billing_plan_term_versions(school_id,billing_plan_id,effective_on desc);

alter table public.billing_plan_term_versions enable row level security;
create policy billing_plan_term_versions_finance_read
  on public.billing_plan_term_versions
  for select to authenticated
  using (private.has_school_role(school_id,array['school_admin','finance']));

revoke all on public.billing_plan_term_versions from public,anon,authenticated;
grant select on public.billing_plan_term_versions to authenticated;

create trigger billing_plan_term_versions_append_only
  before update or delete on public.billing_plan_term_versions
  for each row execute function private.prevent_append_only_mutation();

create or replace function private.schedule_school_billing_plan_terms(
  p_school_id uuid,
  p_billing_plan_id uuid,
  p_effective_on date,
  p_description text,
  p_monthly_amount numeric,
  p_discount_amount numeric,
  p_due_day integer,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_plan public.billing_plans%rowtype;
  v_previous public.billing_plan_term_versions%rowtype;
  v_previous_description text;
  v_previous_monthly_amount numeric(12,2);
  v_previous_discount_amount numeric(12,2);
  v_previous_due_day smallint;
  v_description text := nullif(btrim(p_description),'');
  v_reason text := nullif(btrim(p_reason),'');
  v_version_id uuid;
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin']) then
    raise exception 'Only school management may schedule billing contract term changes'
      using errcode='42501';
  end if;

  if p_billing_plan_id is null
     or p_effective_on is null
     or extract(day from p_effective_on)<>1
     or p_effective_on < (date_trunc('month',current_date)+interval '1 month')::date
     or v_description is null or length(v_description)>160
     or p_monthly_amount is null or p_monthly_amount<=0 or p_monthly_amount>9999999999
     or p_discount_amount is null or p_discount_amount<0 or p_discount_amount>=p_monthly_amount
     or p_due_day is null or p_due_day not between 1 and 31
     or v_reason is null or length(v_reason)<10 or length(v_reason)>500 then
    raise exception 'Contract terms require a valid future competence, amount, discount, due day and reason'
      using errcode='22023';
  end if;

  -- Serialize amendments against each other and against contract lifecycle changes.
  select * into v_plan
  from public.billing_plans
  where school_id=p_school_id and id=p_billing_plan_id
  for update;

  if not found then
    raise exception 'Billing plan not found in this school'
      using errcode='P0002';
  end if;

  if v_plan.status<>'active' or v_plan.billing_frequency<>'monthly' then
    raise exception 'Only an active monthly contract can receive scheduled term changes'
      using errcode='22023';
  end if;

  if p_effective_on<=v_plan.starts_on
     or (v_plan.ends_on is not null and p_effective_on>v_plan.ends_on) then
    raise exception 'The new terms must take effect while the contract is in force'
      using errcode='22023';
  end if;

  -- A future charge already issued for this competence cannot be rewritten to match new terms.
  if exists (
    select 1
    from public.receivable_charges c
    where c.school_id=p_school_id
      and c.billing_plan_id=p_billing_plan_id
      and c.competence>=p_effective_on
  ) then
    raise exception 'A charge record already exists for this or a later competence; its terms cannot be rewritten, even if that charge was later voided'
      using errcode='23514';
  end if;

  if exists (
    select 1
    from public.billing_plan_term_versions t
    where t.school_id=p_school_id
      and t.billing_plan_id=p_billing_plan_id
      and t.effective_on>p_effective_on
  ) then
    raise exception 'Contract term versions must be scheduled in chronological competence order'
      using errcode='22023';
  end if;

  select * into v_previous
  from public.billing_plan_term_versions t
  where t.school_id=p_school_id
    and t.billing_plan_id=p_billing_plan_id
    and t.effective_on<p_effective_on
  order by t.effective_on desc
  limit 1;

  if found then
    v_previous_description := v_previous.description;
    v_previous_monthly_amount := v_previous.monthly_amount;
    v_previous_discount_amount := v_previous.discount_amount;
    v_previous_due_day := v_previous.due_day;
  else
    v_previous_description := v_plan.description;
    v_previous_monthly_amount := v_plan.monthly_amount;
    v_previous_discount_amount := v_plan.discount_amount;
    v_previous_due_day := v_plan.due_day;
  end if;

  if v_description=v_previous_description
     and p_monthly_amount=v_previous_monthly_amount
     and p_discount_amount=v_previous_discount_amount
     and p_due_day=v_previous_due_day then
    raise exception 'The scheduled terms are identical to the terms already in force'
      using errcode='22023';
  end if;

  insert into public.billing_plan_term_versions(
    school_id,billing_plan_id,effective_on,description,monthly_amount,discount_amount,due_day,
    previous_description,previous_monthly_amount,previous_discount_amount,previous_due_day,
    reason,changed_by
  ) values (
    p_school_id,p_billing_plan_id,p_effective_on,v_description,p_monthly_amount,p_discount_amount,p_due_day,
    v_previous_description,v_previous_monthly_amount,v_previous_discount_amount,v_previous_due_day,
    v_reason,v_actor
  )
  returning id into v_version_id;

  return v_version_id;
end;
$$;

create or replace function public.schedule_school_billing_plan_terms(
  p_school_id uuid,
  p_billing_plan_id uuid,
  p_effective_on date,
  p_description text,
  p_monthly_amount numeric,
  p_discount_amount numeric,
  p_due_day integer,
  p_reason text
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.schedule_school_billing_plan_terms(
    p_school_id,p_billing_plan_id,p_effective_on,p_description,
    p_monthly_amount,p_discount_amount,p_due_day,p_reason
  );
$$;

revoke all on function private.schedule_school_billing_plan_terms(uuid,uuid,date,text,numeric,numeric,integer,text)
  from public,anon,authenticated;
grant execute on function private.schedule_school_billing_plan_terms(uuid,uuid,date,text,numeric,numeric,integer,text)
  to authenticated;
revoke all on function public.schedule_school_billing_plan_terms(uuid,uuid,date,text,numeric,numeric,integer,text)
  from public,anon;
grant execute on function public.schedule_school_billing_plan_terms(uuid,uuid,date,text,numeric,numeric,integer,text)
  to authenticated;

comment on table public.billing_plan_term_versions is
  'Immutable full snapshots of future contract terms. The monthly billing plan retains one identity; this table defines the effective-dated schedule.';

-- Return the effective terms and the upcoming immutable version history to the Finance workspace.
-- Keep the original charge allocation-history marker introduced by the previous migration.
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
    '{billingPlans}',
    coalesce(
      jsonb_agg(
        plan.value || jsonb_build_object(
          'description',coalesce(terms.description,plan.value->>'description'),
          'monthlyAmount',coalesce(terms.monthly_amount,(plan.value->>'monthlyAmount')::numeric),
          'discountAmount',coalesce(terms.discount_amount,(plan.value->>'discountAmount')::numeric),
          'dueDay',coalesce(terms.due_day,(plan.value->>'dueDay')::integer)
        )
        order by plan.ordinality
      ),
      '[]'::jsonb
    )
  )
  into v_result
  from jsonb_array_elements(coalesce(v_result->'billingPlans','[]'::jsonb))
    with ordinality as plan(value,ordinality)
  left join lateral (
    select t.description,t.monthly_amount,t.discount_amount,t.due_day
    from public.billing_plan_term_versions t
    where t.school_id=p_school_id
      and t.billing_plan_id=(plan.value->>'id')::uuid
      and t.effective_on<=current_date
    order by t.effective_on desc
    limit 1
  ) terms on true;

  select v_result || jsonb_build_object(
    'billingPlanTermVersions',
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',x.id,
        'billingPlanId',x.billing_plan_id,
        'effectiveOn',x.effective_on,
        'description',x.description,
        'monthlyAmount',x.monthly_amount,
        'discountAmount',x.discount_amount,
        'dueDay',x.due_day,
        'previousDescription',x.previous_description,
        'previousMonthlyAmount',x.previous_monthly_amount,
        'previousDiscountAmount',x.previous_discount_amount,
        'previousDueDay',x.previous_due_day,
        'reason',x.reason,
        'changedAt',x.created_at
      ) order by x.effective_on desc,x.created_at desc)
      from (
        select t.*
        from public.billing_plan_term_versions t
        where t.school_id=p_school_id
        order by t.effective_on desc
        limit 500
      ) x
    ),'[]'::jsonb)
  )
  into v_result;

  -- A contract ending in a future competence remains billable until that competence.
  select jsonb_set(
    v_result,
    '{metrics}',
    (v_result->'metrics') || jsonb_build_object(
      'activeMonthlyPlanCount',coalesce((
        select count(*)::integer
        from public.billing_plans bp
        where bp.school_id=p_school_id
          and bp.billing_frequency='monthly'
          and bp.status in ('active','ended')
          and bp.starts_on<=current_date
          and (bp.ends_on is null or bp.ends_on>=current_date)
      ),0),
      'monthlyContractValue',coalesce((
        select sum(coalesce(t.monthly_amount,bp.monthly_amount)-coalesce(t.discount_amount,bp.discount_amount))
        from public.billing_plans bp
        left join lateral (
          select v.monthly_amount,v.discount_amount
          from public.billing_plan_term_versions v
          where v.school_id=bp.school_id
            and v.billing_plan_id=bp.id
            and v.effective_on<=current_date
          order by v.effective_on desc
          limit 1
        ) t on true
        where bp.school_id=p_school_id
          and bp.billing_frequency='monthly'
          and bp.status in ('active','ended')
          and bp.starts_on<=current_date
          and (bp.ends_on is null or bp.ends_on>=current_date)
      ),0)
    )
  )
  into v_result;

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
  'Finance overview returns current effective contract terms, upcoming immutable term versions, balances and payment-allocation history.';

-- Emit each monthly receivable using the term version effective for that competence.
-- An ended contract with a future ends_on remains billable through the month before its end.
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
  v_terms public.billing_plan_term_versions%rowtype;
  v_student_status text;
  v_month date;
  v_next_month date;
  v_due_on date;
  v_reference text;
  v_created integer := 0;
  v_category_id uuid;
  v_description text;
  v_monthly_amount numeric(12,2);
  v_discount_amount numeric(12,2);
  v_due_day smallint;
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
      and bp.status in ('active','ended')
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

    select * into v_terms
    from public.billing_plan_term_versions t
    where t.school_id=p_school_id
      and t.billing_plan_id=v_plan.id
      and t.effective_on<=v_month
    order by t.effective_on desc
    limit 1;

    if found then
      v_description := v_terms.description;
      v_monthly_amount := v_terms.monthly_amount;
      v_discount_amount := v_terms.discount_amount;
      v_due_day := v_terms.due_day;
    else
      v_description := v_plan.description;
      v_monthly_amount := v_plan.monthly_amount;
      v_discount_amount := v_plan.discount_amount;
      v_due_day := v_plan.due_day;
    end if;

    v_due_on := make_date(
      extract(year from v_month)::integer,
      extract(month from v_month)::integer,
      least(v_due_day,extract(day from (v_next_month-1))::integer)
    );
    v_reference := 'MENS-'||to_char(v_month,'YYYYMM')||'-'||replace(left(v_plan.id::text,8),'-','');

    insert into public.receivable_charges(
      school_id,student_id,billing_plan_id,category_id,reference_code,competence,
      description,charge_type,gross_amount,discount_amount,fee_amount,due_on,
      status,issued_at,created_by
    ) values (
      p_school_id,v_plan.student_id,v_plan.id,v_category_id,v_reference,v_month,
      v_description,'tuition',v_monthly_amount,v_discount_amount,0,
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

create or replace function public.generate_school_monthly_charges(
  p_school_id uuid,p_competence date
)
returns integer
language sql
security invoker
set search_path = ''
as $$
  select private.generate_school_monthly_charges(p_school_id,p_competence);
$$;

revoke all on function private.generate_school_monthly_charges(uuid,date) from public,anon,authenticated;
grant execute on function private.generate_school_monthly_charges(uuid,date) to authenticated;
revoke all on function public.generate_school_monthly_charges(uuid,date) from public,anon;
grant execute on function public.generate_school_monthly_charges(uuid,date) to authenticated;

comment on function public.generate_school_monthly_charges(uuid,date) is
  'Emits monthly charges from the full contract term version effective on the competence; never mutates prior receivables.';
