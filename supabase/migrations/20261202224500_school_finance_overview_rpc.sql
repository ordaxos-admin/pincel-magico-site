-- Finance read model: expose only the minimum joined labels needed by the Finance workspace.
-- Tenant and role checks happen inside the definer; the public wrapper remains invoker-secured.

create or replace function private.get_school_finance_overview(p_school_id uuid)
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
    raise exception 'Only active Finance or school management membership may read financial records'
      using errcode='42501';
  end if;

  select jsonb_build_object(
    'metrics',jsonb_build_object(
      'activeMonthlyPlanCount',(
        select count(*)::integer from public.billing_plans bp
        where bp.school_id=p_school_id and bp.status='active' and bp.billing_frequency='monthly'
      ),
      'monthlyContractValue',coalesce((
        select sum(bp.monthly_amount-bp.discount_amount)
        from public.billing_plans bp
        where bp.school_id=p_school_id and bp.status='active' and bp.billing_frequency='monthly'
      ),0),
      'openReceivableBalance',coalesce((
        select sum(rb.balance) from public.receivable_balances rb
        where rb.school_id=p_school_id and rb.derived_status not in ('draft','void') and rb.balance>0
      ),0),
      'overdueReceivableBalance',coalesce((
        select sum(rb.balance) from public.receivable_balances rb
        where rb.school_id=p_school_id and rb.derived_status='overdue' and rb.balance>0
      ),0),
      'receiptsThisMonth',coalesce((
        select sum(p.amount) from public.payments p
        where p.school_id=p_school_id and p.status='confirmed'
          and p.confirmed_at>=date_trunc('month',now())
          and p.confirmed_at<date_trunc('month',now())+interval '1 month'
      ),0),
      'openPayablesBalance',coalesce((
        select sum(pb.balance) from public.payable_balances pb
        join public.payables b on b.school_id=pb.school_id and b.id=pb.payable_id
        where pb.school_id=p_school_id and b.status in ('approved','partially_paid','overdue') and pb.balance>0
      ),0),
      'cashPosition',coalesce((
        select sum(a.opening_balance+coalesce(t.net_amount,0))
        from public.cash_accounts a
        left join lateral (
          select sum(case when ct.direction='inflow' then ct.amount else -ct.amount end) as net_amount
          from public.cash_transactions ct
          where ct.school_id=a.school_id and ct.cash_account_id=a.id
            and ct.occurred_at::date>=a.opening_balance_date
        ) t on true
        where a.school_id=p_school_id and a.is_active
      ),0)
    ),
    'billingPlans',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',x.id,'studentId',x.student_id,'studentName',x.student_name,
        'contractNumber',x.contract_number,'description',x.description,
        'monthlyAmount',x.monthly_amount,'discountAmount',x.discount_amount,
        'dueDay',x.due_day,'startsOn',x.starts_on,'endsOn',x.ends_on,
        'billingFrequency',x.billing_frequency,'status',x.status
      ) order by x.created_at desc)
      from (
        select bp.id,bp.student_id,s.full_name as student_name,bp.contract_number,bp.description,
          bp.monthly_amount,bp.discount_amount,bp.due_day,bp.starts_on,bp.ends_on,
          bp.billing_frequency,bp.status,bp.created_at
        from public.billing_plans bp
        join public.students s on s.school_id=bp.school_id and s.id=bp.student_id
        where bp.school_id=p_school_id
        order by bp.created_at desc limit 250
      ) x
    ),'[]'::jsonb),
    'receivableCharges',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',x.id,'studentId',x.student_id,'studentName',x.student_name,
        'billingPlanId',x.billing_plan_id,'referenceCode',x.reference_code,
        'competence',x.competence,'description',x.description,'chargeType',x.charge_type,
        'totalAmount',x.total_amount,'amountPaid',x.amount_paid,'balance',x.balance,
        'dueOn',x.due_on,'status',x.derived_status,'issuedAt',x.issued_at
      ) order by x.due_on desc,x.created_at desc)
      from (
        select c.id,c.student_id,s.full_name as student_name,c.billing_plan_id,c.reference_code,
          c.competence,c.description,c.charge_type,rb.total_amount,rb.amount_paid,rb.balance,
          rb.due_on,rb.derived_status,c.issued_at,c.created_at
        from public.receivable_charges c
        join public.students s on s.school_id=c.school_id and s.id=c.student_id
        join public.receivable_balances rb on rb.school_id=c.school_id and rb.charge_id=c.id
        where c.school_id=p_school_id
        order by c.due_on desc,c.created_at desc limit 250
      ) x
    ),'[]'::jsonb),
    'payments',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',x.id,'studentId',x.student_id,'studentName',x.student_name,
        'receiptNumber',x.receipt_number,'amount',x.amount,'paymentMethod',x.payment_method,
        'status',x.status,'paidAt',x.paid_at,'confirmedAt',x.confirmed_at
      ) order by x.created_at desc)
      from (
        select p.id,p.student_id,s.full_name as student_name,p.receipt_number,p.amount,
          p.payment_method,p.status,p.paid_at,p.confirmed_at,p.created_at
        from public.payments p
        join public.students s on s.school_id=p.school_id and s.id=p.student_id
        where p.school_id=p_school_id
        order by p.created_at desc limit 150
      ) x
    ),'[]'::jsonb),
    'payables',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',x.id,'vendorName',x.vendor_name,'documentNumber',x.document_number,
        'description',x.description,'competence',x.competence,'totalAmount',x.total_amount,
        'amountPaid',x.amount_paid,'balance',x.balance,'dueOn',x.due_on,'status',x.status
      ) order by x.due_on asc,x.created_at desc)
      from (
        select b.id,coalesce(v.display_name,v.legal_name,'Fornecedor não informado') as vendor_name,
          b.document_number,b.description,b.competence,pb.total_amount,pb.amount_paid,
          pb.balance,b.due_on,b.status,b.created_at
        from public.payables b
        left join public.vendors v on v.school_id=b.school_id and v.id=b.vendor_id
        join public.payable_balances pb on pb.school_id=b.school_id and pb.payable_id=b.id
        where b.school_id=p_school_id
        order by b.due_on asc,b.created_at desc limit 200
      ) x
    ),'[]'::jsonb),
    'cashAccounts',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',x.id,'code',x.code,'name',x.name,'accountType',x.account_type,
        'openingBalance',x.opening_balance,'currentBalance',x.current_balance,'isActive',x.is_active
      ) order by x.name)
      from (
        select a.id,a.code,a.name,a.account_type,a.opening_balance,a.is_active,
          a.opening_balance+coalesce(t.net_amount,0) as current_balance
        from public.cash_accounts a
        left join lateral (
          select sum(case when ct.direction='inflow' then ct.amount else -ct.amount end) as net_amount
          from public.cash_transactions ct
          where ct.school_id=a.school_id and ct.cash_account_id=a.id
            and ct.occurred_at::date>=a.opening_balance_date
        ) t on true
        where a.school_id=p_school_id
        order by a.name limit 100
      ) x
    ),'[]'::jsonb),
    'cashTransactions',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',x.id,'accountName',x.account_name,'direction',x.direction,'amount',x.amount,
        'occurredAt',x.occurred_at,'description',x.description,'sourceType',x.source_type,
        'reference',x.reference
      ) order by x.occurred_at desc)
      from (
        select ct.id,a.name as account_name,ct.direction,ct.amount,ct.occurred_at,
          ct.description,ct.source_type,ct.reference
        from public.cash_transactions ct
        join public.cash_accounts a on a.school_id=ct.school_id and a.id=ct.cash_account_id
        where ct.school_id=p_school_id
        order by ct.occurred_at desc limit 150
      ) x
    ),'[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function private.get_school_finance_overview(uuid) from public,anon,authenticated;
grant execute on function private.get_school_finance_overview(uuid) to authenticated;

create or replace function public.get_school_finance_overview(p_school_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.get_school_finance_overview(p_school_id);
$$;

revoke all on function public.get_school_finance_overview(uuid) from public,anon;
grant execute on function public.get_school_finance_overview(uuid) to authenticated;

comment on function public.get_school_finance_overview(uuid) is
  'Returns a tenant-scoped, Finance-only live read model with minimal student/vendor labels and balances derived from the canonical ledgers.';
