-- Bank statement imports and reconciliation are append-only and never mutate the cashbook.
-- Positive statement amounts are inflows; negative amounts are outflows.

create or replace function private.import_school_bank_statement_lines(
  p_school_id uuid,
  p_cash_account_id uuid,
  p_lines jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_account public.cash_accounts%rowtype;
  v_line jsonb;
  v_external_id text;
  v_occurred_at timestamptz;
  v_description text;
  v_signed_amount numeric(12,2);
  v_external_reference text;
  v_existing public.bank_statement_lines%rowtype;
  v_inserted integer := 0;
  v_skipped integer := 0;
  v_new_id uuid;
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','finance']) then
    raise exception 'Only Finance or school management may import bank statements'
      using errcode='42501';
  end if;

  if p_lines is null or jsonb_typeof(p_lines)<>'array'
     or jsonb_array_length(p_lines)<1 or jsonb_array_length(p_lines)>1000 then
    raise exception 'A bank import must contain between 1 and 1000 statement lines'
      using errcode='22023';
  end if;

  select * into v_account
  from public.cash_accounts
  where school_id=p_school_id and id=p_cash_account_id
  for update;

  if not found or not v_account.is_active
     or v_account.account_type not in ('bank','payment_provider') then
    raise exception 'An active bank or payment-provider account is required'
      using errcode='23503';
  end if;

  for v_line in
    select value from jsonb_array_elements(p_lines)
  loop
    if jsonb_typeof(v_line)<>'object' then
      raise exception 'Every bank statement line must be a JSON object'
        using errcode='22023';
    end if;

    v_external_id := nullif(btrim(v_line->>'external_line_id'),'');
    v_description := nullif(btrim(v_line->>'description'),'');
    v_external_reference := nullif(btrim(v_line->>'external_reference'),'');

    if v_external_id is null or length(v_external_id)>160
       or v_description is null or length(v_description)>300
       or (v_external_reference is not null and length(v_external_reference)>160)
       or nullif(btrim(v_line->>'occurred_at'),'') is null
       or nullif(btrim(v_line->>'signed_amount'),'') is null then
      raise exception 'Bank statement line identity, date, description and amount are required'
        using errcode='22023';
    end if;

    begin
      v_occurred_at := (v_line->>'occurred_at')::timestamptz;
      v_signed_amount := (v_line->>'signed_amount')::numeric(12,2);
    exception when others then
      raise exception 'Bank statement line date or signed amount is invalid'
        using errcode='22023';
    end;

    if v_occurred_at is null or v_signed_amount is null or v_signed_amount=0 then
      raise exception 'Bank statement line date and non-zero amount are required'
        using errcode='22023';
    end if;

    insert into public.bank_statement_lines(
      school_id,cash_account_id,external_line_id,occurred_at,description,
      signed_amount,external_reference
    ) values (
      p_school_id,p_cash_account_id,v_external_id,v_occurred_at,v_description,
      v_signed_amount,v_external_reference
    )
    on conflict (school_id,cash_account_id,external_line_id) do nothing
    returning id into v_new_id;

    if v_new_id is not null then
      v_inserted := v_inserted+1;
      v_new_id := null;
    else
      select * into v_existing
      from public.bank_statement_lines
      where school_id=p_school_id
        and cash_account_id=p_cash_account_id
        and external_line_id=v_external_id
      for update;

      if not found
         or v_existing.occurred_at is distinct from v_occurred_at
         or v_existing.description is distinct from v_description
         or v_existing.signed_amount is distinct from v_signed_amount
         or v_existing.external_reference is distinct from v_external_reference then
        raise exception 'External statement line identifier % was reused with different details',v_external_id
          using errcode='23505';
      end if;
      v_skipped := v_skipped+1;
    end if;
  end loop;

  return jsonb_build_object('inserted',v_inserted,'skipped',v_skipped);
end;
$$;

create or replace function private.match_school_bank_statement_line(
  p_school_id uuid,
  p_statement_line_id uuid,
  p_cash_transaction_id uuid,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_line public.bank_statement_lines%rowtype;
  v_transaction public.cash_transactions%rowtype;
  v_existing public.bank_reconciliation_matches%rowtype;
  v_match_id uuid;
  v_note text := nullif(btrim(p_note),'');
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','finance']) then
    raise exception 'Only Finance or school management may reconcile bank statement lines'
      using errcode='42501';
  end if;
  if p_statement_line_id is null or p_cash_transaction_id is null
     or (v_note is not null and length(v_note)>500) then
    raise exception 'Statement line, cash transaction and a valid note are required'
      using errcode='22023';
  end if;

  -- Deterministic locking order: statement line, then cash transaction.
  select * into v_line
  from public.bank_statement_lines
  where school_id=p_school_id and id=p_statement_line_id
  for update;

  if not found then
    raise exception 'Bank statement line not found in this school'
      using errcode='P0002';
  end if;

  select * into v_transaction
  from public.cash_transactions
  where school_id=p_school_id and id=p_cash_transaction_id
  for update;

  if not found then
    raise exception 'Cash transaction not found in this school'
      using errcode='P0002';
  end if;

  select * into v_existing
  from public.bank_reconciliation_matches
  where school_id=p_school_id
    and (bank_statement_line_id=p_statement_line_id
      or cash_transaction_id=p_cash_transaction_id)
  for update;

  if found then
    if v_existing.bank_statement_line_id=p_statement_line_id
       and v_existing.cash_transaction_id=p_cash_transaction_id then
      return v_existing.id;
    end if;
    raise exception 'Statement line or cash transaction is already reconciled'
      using errcode='23505';
  end if;

  if v_line.cash_account_id<>v_transaction.cash_account_id then
    raise exception 'Statement line and cash transaction belong to different accounts'
      using errcode='23503';
  end if;
  if (v_line.signed_amount>0 and v_transaction.direction<>'inflow')
     or (v_line.signed_amount<0 and v_transaction.direction<>'outflow') then
    raise exception 'Statement and cash transaction directions do not match'
      using errcode='22023';
  end if;
  if abs(v_line.signed_amount)<>v_transaction.amount then
    raise exception 'Statement and cash transaction amounts do not match'
      using errcode='22003';
  end if;
  if abs(v_line.occurred_at::date-v_transaction.occurred_at::date)>7 then
    raise exception 'Statement and cash transaction dates differ by more than seven days'
      using errcode='22023';
  end if;

  insert into public.bank_reconciliation_matches(
    school_id,bank_statement_line_id,cash_transaction_id,matched_by,match_note
  ) values (
    p_school_id,p_statement_line_id,p_cash_transaction_id,v_actor,v_note
  )
  returning id into v_match_id;

  return v_match_id;
end;
$$;

create or replace function private.get_school_bank_reconciliation(
  p_school_id uuid,
  p_cash_account_id uuid default null
)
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
    raise exception 'Only Finance or school management may read bank reconciliation'
      using errcode='42501';
  end if;

  if p_cash_account_id is not null and not exists (
    select 1 from public.cash_accounts
    where school_id=p_school_id and id=p_cash_account_id
  ) then
    raise exception 'Cash account not found in this school'
      using errcode='23503';
  end if;

  select jsonb_build_object(
    'accounts',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',x.id,'code',x.code,'name',x.name,'accountType',x.account_type
      ) order by x.name)
      from (
        select a.id,a.code,a.name,a.account_type
        from public.cash_accounts a
        where a.school_id=p_school_id
          and a.account_type in ('bank','payment_provider')
          and a.is_active
          and (p_cash_account_id is null or a.id=p_cash_account_id)
        order by a.name limit 100
      ) x
    ),'[]'::jsonb),
    'statementLines',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',x.id,'cashAccountId',x.cash_account_id,'accountName',x.account_name,
        'externalLineId',x.external_line_id,'occurredAt',x.occurred_at,
        'description',x.description,'signedAmount',x.signed_amount,
        'externalReference',x.external_reference,'matchId',x.match_id,
        'cashTransactionId',x.cash_transaction_id,'matchedAt',x.matched_at,
        'matchNote',x.match_note
      ) order by x.occurred_at desc,x.id)
      from (
        select l.id,l.cash_account_id,a.name as account_name,l.external_line_id,
          l.occurred_at,l.description,l.signed_amount,l.external_reference,
          m.id as match_id,m.cash_transaction_id,m.matched_at,m.match_note
        from public.bank_statement_lines l
        join public.cash_accounts a on a.school_id=l.school_id and a.id=l.cash_account_id
        left join public.bank_reconciliation_matches m
          on m.school_id=l.school_id and m.bank_statement_line_id=l.id
        where l.school_id=p_school_id
          and (p_cash_account_id is null or l.cash_account_id=p_cash_account_id)
        order by l.occurred_at desc,l.id limit 500
      ) x
    ),'[]'::jsonb),
    'unmatchedCashTransactions',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',x.id,'cashAccountId',x.cash_account_id,'accountName',x.account_name,
        'direction',x.direction,'amount',x.amount,'occurredAt',x.occurred_at,
        'description',x.description,'reference',x.reference
      ) order by x.occurred_at desc,x.id)
      from (
        select ct.id,ct.cash_account_id,a.name as account_name,ct.direction,
          ct.amount,ct.occurred_at,ct.description,ct.reference
        from public.cash_transactions ct
        join public.cash_accounts a on a.school_id=ct.school_id and a.id=ct.cash_account_id
        where ct.school_id=p_school_id
          and (p_cash_account_id is null or ct.cash_account_id=p_cash_account_id)
          and not exists (
            select 1 from public.bank_reconciliation_matches m
            where m.school_id=ct.school_id and m.cash_transaction_id=ct.id
          )
        order by ct.occurred_at desc,ct.id limit 500
      ) x
    ),
    '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function private.import_school_bank_statement_lines(uuid,uuid,jsonb) from public,anon,authenticated;
revoke all on function private.match_school_bank_statement_line(uuid,uuid,uuid,text) from public,anon,authenticated;
revoke all on function private.get_school_bank_reconciliation(uuid,uuid) from public,anon,authenticated;
grant execute on function private.import_school_bank_statement_lines(uuid,uuid,jsonb) to authenticated;
grant execute on function private.match_school_bank_statement_line(uuid,uuid,uuid,text) to authenticated;
grant execute on function private.get_school_bank_reconciliation(uuid,uuid) to authenticated;

create or replace function public.import_school_bank_statement_lines(
  p_school_id uuid,p_cash_account_id uuid,p_lines jsonb
)
returns jsonb language sql security invoker set search_path=''
as $$ select private.import_school_bank_statement_lines(p_school_id,p_cash_account_id,p_lines); $$;

create or replace function public.match_school_bank_statement_line(
  p_school_id uuid,p_statement_line_id uuid,p_cash_transaction_id uuid,p_note text default null
)
returns uuid language sql security invoker set search_path=''
as $$ select private.match_school_bank_statement_line(p_school_id,p_statement_line_id,p_cash_transaction_id,p_note); $$;

create or replace function public.get_school_bank_reconciliation(
  p_school_id uuid,p_cash_account_id uuid default null
)
returns jsonb language sql security invoker set search_path=''
as $$ select private.get_school_bank_reconciliation(p_school_id,p_cash_account_id); $$;

revoke all on function public.import_school_bank_statement_lines(uuid,uuid,jsonb) from public,anon;
revoke all on function public.match_school_bank_statement_line(uuid,uuid,uuid,text) from public,anon;
revoke all on function public.get_school_bank_reconciliation(uuid,uuid) from public,anon;
grant execute on function public.import_school_bank_statement_lines(uuid,uuid,jsonb) to authenticated;
grant execute on function public.match_school_bank_statement_line(uuid,uuid,uuid,text) to authenticated;
grant execute on function public.get_school_bank_reconciliation(uuid,uuid) to authenticated;

comment on function public.import_school_bank_statement_lines(uuid,uuid,jsonb) is
  'Imports up to 1000 idempotent external statement lines per account. Reused identifiers with changed data fail the entire transaction.';
comment on function public.match_school_bank_statement_line(uuid,uuid,uuid,text) is
  'Creates an append-only one-to-one bank-to-cash reconciliation after account, direction, amount and date validation.';
comment on function public.get_school_bank_reconciliation(uuid,uuid) is
  'Returns tenant-scoped bank statement lines and unmatched cash transactions for the Finance reconciliation workspace.';
