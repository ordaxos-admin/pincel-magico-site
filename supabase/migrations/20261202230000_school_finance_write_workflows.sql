-- Controlled financial write workflows.
-- The Finance UI must use RPCs: direct table writes are reduced to read-only access.

-- Duplicate active monthly plans are serialized by the student-row lock in approve_school_billing_plan.
drop policy if exists billing_plans_finance_manage on public.billing_plans;
create policy billing_plans_finance_read on public.billing_plans
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','finance'])
  or private.is_guardian_financial(school_id,student_id)
);

drop policy if exists billing_plan_changes_finance_insert on public.billing_plan_changes;

drop policy if exists receivable_charges_finance_draft_insert on public.receivable_charges;

drop policy if exists payments_finance_pending_insert on public.payments;

drop policy if exists payables_finance_draft_insert on public.payables;

drop policy if exists vendors_finance_manage on public.vendors;

drop policy if exists cash_accounts_finance_manage on public.cash_accounts;

-- Read-only, minimal form options: student names, vendors and expense categories.
create or replace function private.get_school_finance_form_options(p_school_id uuid)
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
    raise exception 'Only active Finance or school management membership may read financial options'
      using errcode='42501';
  end if;

  select jsonb_build_object(
    'students',coalesce((
      select jsonb_agg(jsonb_build_object('id',x.id,'name',x.full_name) order by x.full_name)
      from (
        select s.id,s.full_name
        from public.students s
        where s.school_id=p_school_id and s.record_status='active'
        order by s.full_name limit 500
      ) x
    ),'[]'::jsonb),
    'vendors',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',x.id,'name',coalesce(x.display_name,x.legal_name)
      ) order by coalesce(x.display_name,x.legal_name))
      from (
        select v.id,v.display_name,v.legal_name
        from public.vendors v
        where v.school_id=p_school_id and v.status='active'
        order by coalesce(v.display_name,v.legal_name) limit 250
      ) x
    ),'[]'::jsonb),
    'expenseCategories',coalesce((
      select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name) order by x.name)
      from (
        select c.id,c.name
        from public.finance_categories c
        where c.school_id=p_school_id and c.category_type='expense' and c.is_active
        order by c.name limit 100
      ) x
    ),'[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

create or replace function public.get_school_finance_form_options(p_school_id uuid)
returns jsonb language sql security invoker set search_path=''
as $$ select private.get_school_finance_form_options(p_school_id); $$;

-- Draft recurring plan. Activation is a separate school-management approval.
create or replace function private.create_school_billing_plan(
  p_school_id uuid,
  p_student_id uuid,
  p_description text,
  p_monthly_amount numeric,
  p_discount_amount numeric,
  p_due_day integer,
  p_starts_on date,
  p_ends_on date default null,
  p_contract_number text default null,
  p_billing_frequency text default 'monthly'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_student public.students%rowtype;
  v_plan_id uuid;
  v_description text := nullif(btrim(p_description),'');
  v_contract_number text := nullif(btrim(p_contract_number),'');
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','finance']) then
    raise exception 'Only Finance or school management may create billing plans'
      using errcode='42501';
  end if;
  if v_description is null or length(v_description)>160
     or p_monthly_amount is null or p_monthly_amount<=0
     or p_monthly_amount>9999999999
     or p_discount_amount is null or p_discount_amount<0
     or p_discount_amount>=p_monthly_amount
     or p_due_day is null or p_due_day not between 1 and 31
     or p_starts_on is null
     or (p_ends_on is not null and p_ends_on<p_starts_on)
     or p_billing_frequency not in ('monthly','annual','one_time','custom')
     or (v_contract_number is not null and length(v_contract_number)>64) then
    raise exception 'Billing plan fields are invalid'
      using errcode='22023';
  end if;

  select * into v_student
  from public.students
  where school_id=p_school_id and id=p_student_id
  for update;

  if not found or v_student.record_status<>'active' then
    raise exception 'Billing plans require an active student in this school'
      using errcode='23503';
  end if;

  if p_billing_frequency='monthly' and exists (
    select 1 from public.billing_plans bp
    where bp.school_id=p_school_id and bp.student_id=p_student_id
      and bp.status in ('draft','active','suspended')
      and bp.billing_frequency='monthly'
  ) then
    raise exception 'The student already has a monthly billing plan; review the existing contract first'
      using errcode='23505';
  end if;

  insert into public.billing_plans(
    school_id,student_id,contract_number,description,monthly_amount,discount_amount,
    due_day,starts_on,ends_on,billing_frequency,status
  ) values (
    p_school_id,p_student_id,v_contract_number,v_description,p_monthly_amount,
    p_discount_amount,p_due_day,p_starts_on,p_ends_on,p_billing_frequency,'draft'
  )
  returning id into v_plan_id;

  insert into public.billing_plan_changes(
    school_id,billing_plan_id,changed_by,change_reason,previous_values,new_values
  ) values (
    p_school_id,v_plan_id,v_actor,'created',
    '{}'::jsonb,
    jsonb_build_object(
      'status','draft','contract_number',v_contract_number,'description',v_description,
      'monthly_amount',p_monthly_amount,'discount_amount',p_discount_amount,
      'due_day',p_due_day,'starts_on',p_starts_on,'ends_on',p_ends_on,
      'billing_frequency',p_billing_frequency
    )
  );

  return v_plan_id;
end;
$$;

create or replace function private.approve_school_billing_plan(
  p_school_id uuid,
  p_billing_plan_id uuid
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
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin']) then
    raise exception 'Only school management may approve a billing plan'
      using errcode='42501';
  end if;

  -- Keep the same lock order as student departure: plan first, student second.
  select * into v_plan
  from public.billing_plans
  where school_id=p_school_id and id=p_billing_plan_id
  for update;

  if not found then
    raise exception 'Billing plan not found'
      using errcode='P0002';
  end if;
  if v_plan.status<>'draft' then
    raise exception 'Only a draft billing plan can be approved'
      using errcode='22023';
  end if;

  select * into v_student
  from public.students
  where school_id=p_school_id and id=v_plan.student_id
  for update;

  if not found or v_student.record_status<>'active' then
    raise exception 'A billing plan can only be approved for an active student'
      using errcode='23503';
  end if;

  if v_plan.ends_on is not null and v_plan.ends_on<v_plan.starts_on then
    raise exception 'Billing plan dates are invalid'
      using errcode='22023';
  end if;

  if v_plan.billing_frequency='monthly' and exists (
    select 1 from public.billing_plans other
    where other.school_id=p_school_id and other.student_id=v_plan.student_id
      and other.id<>v_plan.id and other.status='active'
      and other.billing_frequency='monthly'
  ) then
    raise exception 'The student already has an active monthly billing plan'
      using errcode='23505';
  end if;

  update public.billing_plans
  set status='active',approved_by=v_actor,approved_at=now()
  where school_id=p_school_id and id=p_billing_plan_id;

  insert into public.billing_plan_changes(
    school_id,billing_plan_id,changed_by,change_reason,previous_values,new_values
  ) values (
    p_school_id,v_plan.id,v_actor,'approved',
    jsonb_build_object('status',v_plan.status,'approved_by',v_plan.approved_by,'approved_at',v_plan.approved_at),
    jsonb_build_object('status','active','approved_by',v_actor,'approved_at',now())
  );

  return v_plan.id;
end;
$$;

-- Generate and issue the monthly tuition charges atomically. Stable reference codes make retries safe.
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

-- Record a manual payment and its allocation, confirmation and cash inflow as one transaction.
-- p_request_id is a client-generated UUID retained across retries.
create or replace function private.record_school_payment(
  p_school_id uuid,
  p_charge_id uuid,
  p_amount numeric,
  p_paid_at timestamptz,
  p_payment_method text,
  p_cash_account_id uuid,
  p_request_id uuid,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_charge public.receivable_charges%rowtype;
  v_payment_id uuid;
  v_existing public.payments%rowtype;
  v_allocation_count integer;
  v_existing_allocation numeric(12,2);
  v_existing_charge uuid;
  v_existing_cash_account uuid;
  v_receipt text;
  v_note text := nullif(btrim(p_note),'');
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','finance']) then
    raise exception 'Only Finance or school management may record receipts'
      using errcode='42501';
  end if;
  if p_amount is null or p_amount<=0 or p_amount>9999999999
     or p_paid_at is null
     or p_payment_method not in ('pix','bank_slip','cash','bank_transfer','credit_card','debit_card','other')
     or p_request_id is null
     or (v_note is not null and length(v_note)>500) then
    raise exception 'Payment details are invalid'
      using errcode='22023';
  end if;

  -- An identical retry returns the original receipt, never a second cash movement.
  select * into v_existing
  from public.payments
  where school_id=p_school_id
    and provider='school_portal_manual'
    and provider_reference=p_request_id::text
  for update;

  if found then
    select count(*)::integer,(array_agg(a.amount))[1],(array_agg(a.receivable_charge_id))[1]
    into v_allocation_count,v_existing_allocation,v_existing_charge
    from public.payment_allocations a
    where a.school_id=p_school_id and a.payment_id=v_existing.id;

    select ct.cash_account_id into v_existing_cash_account
    from public.cash_transactions ct
    where ct.school_id=p_school_id and ct.source_type='payment' and ct.source_id=v_existing.id;

    if v_existing.status='confirmed'
       and v_existing.student_id=(select c.student_id from public.receivable_charges c where c.school_id=p_school_id and c.id=p_charge_id)
       and v_existing.amount=p_amount
       and v_existing.payment_method=p_payment_method
       and v_existing_allocation=p_amount
       and v_allocation_count=1
       and v_existing_charge=p_charge_id
       and v_existing_cash_account=p_cash_account_id
       and v_existing.paid_at=p_paid_at then
      return v_existing.id;
    end if;

    raise exception 'This payment request identifier was already used with different details'
      using errcode='23505';
  end if;

  select * into v_charge
  from public.receivable_charges
  where school_id=p_school_id and id=p_charge_id
  for update;

  if not found or v_charge.status not in ('issued','partially_paid','overdue') then
    raise exception 'An issued receivable charge was not found'
      using errcode='P0002';
  end if;
  if not exists (
    select 1 from public.cash_accounts a
    where a.school_id=p_school_id and a.id=p_cash_account_id and a.is_active
  ) then
    raise exception 'Active cash account not found in this school'
      using errcode='23503';
  end if;

  v_receipt := 'REC-'||to_char(p_paid_at at time zone 'UTC','YYYYMMDD')||'-'||left(replace(gen_random_uuid()::text,'-',''),8);

  insert into public.payments(
    school_id,receipt_number,student_id,amount,payment_method,provider,
    provider_reference,status,paid_at,note,created_by
  ) values (
    p_school_id,v_receipt,v_charge.student_id,p_amount,p_payment_method,
    'school_portal_manual',p_request_id::text,'pending',p_paid_at,v_note,v_actor
  )
  returning id into v_payment_id;

  perform private.confirm_school_payment(
    p_school_id,v_payment_id,p_cash_account_id,
    jsonb_build_array(jsonb_build_object('charge_id',p_charge_id,'amount',p_amount))
  );

  return v_payment_id;
end;
$$;

create or replace function private.create_school_vendor(
  p_school_id uuid,
  p_legal_name text,
  p_display_name text default null,
  p_tax_identifier text default null,
  p_email text default null,
  p_phone text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_vendor_id uuid;
  v_legal_name text := nullif(btrim(p_legal_name),'');
  v_display_name text := nullif(btrim(p_display_name),'');
  v_tax text := nullif(btrim(p_tax_identifier),'');
  v_email text := nullif(btrim(p_email),'');
  v_phone text := nullif(btrim(p_phone),'');
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','finance']) then
    raise exception 'Only Finance or school management may register vendors'
      using errcode='42501';
  end if;
  if v_legal_name is null or length(v_legal_name)>180
     or (v_display_name is not null and length(v_display_name)>120)
     or (v_tax is not null and length(v_tax)>32)
     or (v_email is not null and (length(v_email)>254 or v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'))
     or (v_phone is not null and length(v_phone)>32) then
    raise exception 'Vendor details are invalid'
      using errcode='22023';
  end if;

  insert into public.vendors(school_id,legal_name,display_name,tax_identifier,email,phone,status)
  values (p_school_id,v_legal_name,v_display_name,v_tax,v_email,v_phone,'active')
  returning id into v_vendor_id;

  return v_vendor_id;
end;
$$;

create or replace function private.create_school_payable(
  p_school_id uuid,
  p_vendor_id uuid,
  p_category_id uuid,
  p_document_number text,
  p_description text,
  p_competence date,
  p_amount numeric,
  p_due_on date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_payable_id uuid;
  v_description text := nullif(btrim(p_description),'');
  v_document_number text := nullif(btrim(p_document_number),'');
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','finance']) then
    raise exception 'Only Finance or school management may create payables'
      using errcode='42501';
  end if;
  if v_description is null or length(v_description)>240
     or p_competence is null or p_due_on is null
     or p_amount is null or p_amount<=0 or p_amount>9999999999
     or (v_document_number is not null and length(v_document_number)>64)
     or p_due_on<p_competence then
    raise exception 'Payable details are invalid'
      using errcode='22023';
  end if;
  if p_vendor_id is not null and not exists (
    select 1 from public.vendors v
    where v.school_id=p_school_id and v.id=p_vendor_id and v.status='active'
  ) then
    raise exception 'Active vendor not found in this school'
      using errcode='23503';
  end if;
  if p_category_id is not null and not exists (
    select 1 from public.finance_categories c
    where c.school_id=p_school_id and c.id=p_category_id
      and c.category_type='expense' and c.is_active
  ) then
    raise exception 'Active expense category not found in this school'
      using errcode='23503';
  end if;

  insert into public.payables(
    school_id,vendor_id,category_id,document_number,description,competence,
    amount,due_on,status,created_by
  ) values (
    p_school_id,p_vendor_id,p_category_id,v_document_number,v_description,
    p_competence,p_amount,p_due_on,'draft',v_actor
  )
  returning id into v_payable_id;

  return v_payable_id;
end;
$$;

create or replace function private.create_school_cash_account(
  p_school_id uuid,
  p_code text,
  p_name text,
  p_account_type text,
  p_opening_balance numeric,
  p_opening_balance_date date,
  p_bank_name text default null,
  p_account_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_account_id uuid;
  v_code text := nullif(upper(btrim(p_code)),'');
  v_name text := nullif(btrim(p_name),'');
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin']) then
    raise exception 'Only school management may configure cash accounts'
      using errcode='42501';
  end if;
  if v_code is null or length(v_code)>24 or v_name is null or length(v_name)>120
     or p_account_type not in ('cash','bank','payment_provider','other')
     or p_opening_balance is null or abs(p_opening_balance)>9999999999
     or p_opening_balance_date is null
     or (p_bank_name is not null and length(btrim(p_bank_name))>120)
     or (p_account_reference is not null and length(btrim(p_account_reference))>80) then
    raise exception 'Cash account details are invalid'
      using errcode='22023';
  end if;

  insert into public.cash_accounts(
    school_id,code,name,account_type,opening_balance,opening_balance_date,
    bank_name,account_reference,is_active
  ) values (
    p_school_id,v_code,v_name,p_account_type,p_opening_balance,p_opening_balance_date,
    nullif(btrim(p_bank_name),''),nullif(btrim(p_account_reference),''),true
  )
  returning id into v_account_id;

  return v_account_id;
end;
$$;

-- Public invoker wrappers; private implementations validate auth.uid() and school membership.
revoke all on function private.get_school_finance_form_options(uuid) from public,anon,authenticated;
revoke all on function private.create_school_billing_plan(uuid,uuid,text,numeric,numeric,integer,date,date,text,text) from public,anon,authenticated;
revoke all on function private.approve_school_billing_plan(uuid,uuid) from public,anon,authenticated;
revoke all on function private.generate_school_monthly_charges(uuid,date) from public,anon,authenticated;
revoke all on function private.record_school_payment(uuid,uuid,numeric,timestamptz,text,uuid,uuid,text) from public,anon,authenticated;
revoke all on function private.create_school_vendor(uuid,text,text,text,text,text) from public,anon,authenticated;
revoke all on function private.create_school_payable(uuid,uuid,uuid,text,text,date,numeric,date) from public,anon,authenticated;
revoke all on function private.create_school_cash_account(uuid,text,text,text,numeric,date,text,text) from public,anon,authenticated;

grant execute on function private.get_school_finance_form_options(uuid) to authenticated;
grant execute on function private.create_school_billing_plan(uuid,uuid,text,numeric,numeric,integer,date,date,text,text) to authenticated;
grant execute on function private.approve_school_billing_plan(uuid,uuid) to authenticated;
grant execute on function private.generate_school_monthly_charges(uuid,date) to authenticated;
grant execute on function private.record_school_payment(uuid,uuid,numeric,timestamptz,text,uuid,uuid,text) to authenticated;
grant execute on function private.create_school_vendor(uuid,text,text,text,text,text) to authenticated;
grant execute on function private.create_school_payable(uuid,uuid,uuid,text,text,date,numeric,date) to authenticated;
grant execute on function private.create_school_cash_account(uuid,text,text,text,numeric,date,text,text) to authenticated;

create or replace function public.get_school_finance_form_options(p_school_id uuid)
returns jsonb language sql security invoker set search_path=''
as $$ select private.get_school_finance_form_options(p_school_id); $$;
create or replace function public.create_school_billing_plan(p_school_id uuid,p_student_id uuid,p_description text,p_monthly_amount numeric,p_discount_amount numeric,p_due_day integer,p_starts_on date,p_ends_on date,p_contract_number text,p_billing_frequency text)
returns uuid language sql security invoker set search_path=''
as $$ select private.create_school_billing_plan(p_school_id,p_student_id,p_description,p_monthly_amount,p_discount_amount,p_due_day,p_starts_on,p_ends_on,p_contract_number,p_billing_frequency); $$;
create or replace function public.approve_school_billing_plan(p_school_id uuid,p_billing_plan_id uuid)
returns uuid language sql security invoker set search_path=''
as $$ select private.approve_school_billing_plan(p_school_id,p_billing_plan_id); $$;
create or replace function public.generate_school_monthly_charges(p_school_id uuid,p_competence date)
returns integer language sql security invoker set search_path=''
as $$ select private.generate_school_monthly_charges(p_school_id,p_competence); $$;
create or replace function public.record_school_payment(p_school_id uuid,p_charge_id uuid,p_amount numeric,p_paid_at timestamptz,p_payment_method text,p_cash_account_id uuid,p_request_id uuid,p_note text)
returns uuid language sql security invoker set search_path=''
as $$ select private.record_school_payment(p_school_id,p_charge_id,p_amount,p_paid_at,p_payment_method,p_cash_account_id,p_request_id,p_note); $$;
create or replace function public.create_school_vendor(p_school_id uuid,p_legal_name text,p_display_name text,p_tax_identifier text,p_email text,p_phone text)
returns uuid language sql security invoker set search_path=''
as $$ select private.create_school_vendor(p_school_id,p_legal_name,p_display_name,p_tax_identifier,p_email,p_phone); $$;
create or replace function public.create_school_payable(p_school_id uuid,p_vendor_id uuid,p_category_id uuid,p_document_number text,p_description text,p_competence date,p_amount numeric,p_due_on date)
returns uuid language sql security invoker set search_path=''
as $$ select private.create_school_payable(p_school_id,p_vendor_id,p_category_id,p_document_number,p_description,p_competence,p_amount,p_due_on); $$;
create or replace function public.create_school_cash_account(p_school_id uuid,p_code text,p_name text,p_account_type text,p_opening_balance numeric,p_opening_balance_date date,p_bank_name text,p_account_reference text)
returns uuid language sql security invoker set search_path=''
as $$ select private.create_school_cash_account(p_school_id,p_code,p_name,p_account_type,p_opening_balance,p_opening_balance_date,p_bank_name,p_account_reference); $$;

revoke all on function public.get_school_finance_form_options(uuid) from public,anon;
revoke all on function public.create_school_billing_plan(uuid,uuid,text,numeric,numeric,integer,date,date,text,text) from public,anon;
revoke all on function public.approve_school_billing_plan(uuid,uuid) from public,anon;
revoke all on function public.generate_school_monthly_charges(uuid,date) from public,anon;
revoke all on function public.record_school_payment(uuid,uuid,numeric,timestamptz,text,uuid,uuid,text) from public,anon;
revoke all on function public.create_school_vendor(uuid,text,text,text,text,text) from public,anon;
revoke all on function public.create_school_payable(uuid,uuid,uuid,text,text,date,numeric,date) from public,anon;
revoke all on function public.create_school_cash_account(uuid,text,text,text,numeric,date,text,text) from public,anon;

grant execute on function public.get_school_finance_form_options(uuid) to authenticated;
grant execute on function public.create_school_billing_plan(uuid,uuid,text,numeric,numeric,integer,date,date,text,text) to authenticated;
grant execute on function public.approve_school_billing_plan(uuid,uuid) to authenticated;
grant execute on function public.generate_school_monthly_charges(uuid,date) to authenticated;
grant execute on function public.record_school_payment(uuid,uuid,numeric,timestamptz,text,uuid,uuid,text) to authenticated;
grant execute on function public.create_school_vendor(uuid,text,text,text,text,text) to authenticated;
grant execute on function public.create_school_payable(uuid,uuid,uuid,text,text,date,numeric,date) to authenticated;
grant execute on function public.create_school_cash_account(uuid,text,text,text,numeric,date,text,text) to authenticated;

comment on function public.record_school_payment(uuid,uuid,numeric,timestamptz,text,uuid,uuid,text) is
  'Idempotently creates a receipt, allocates it to one issued charge, confirms it and records cash inflow in one transaction.';
comment on function public.generate_school_monthly_charges(uuid,date) is
  'Generates one issued monthly tuition receivable per eligible active plan and competence; retries do not duplicate charges.';
