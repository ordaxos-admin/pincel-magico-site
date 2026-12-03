-- Financial operations: contractual billing, receivables, payment allocation,
-- payables, cash movement ledger and bank reconciliation.
-- Balances are derived from confirmed allocations; never maintained as a second mutable amount.

create table public.billing_plans (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  student_id uuid not null,
  contract_number text,
  description text not null,
  monthly_amount numeric(12,2) not null check (monthly_amount > 0),
  discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  due_day smallint not null check (due_day between 1 and 31),
  starts_on date not null,
  ends_on date,
  billing_frequency text not null default 'monthly' check (billing_frequency in ('monthly','annual','one_time','custom')),
  status text not null default 'draft' check (status in ('draft','active','suspended','ended')),
  approved_by uuid references auth.users(id) on delete restrict,
  approved_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, contract_number),
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  check (discount_amount < monthly_amount),
  check (ends_on is null or ends_on >= starts_on),
  check (status <> 'active' or (approved_by is not null and approved_at is not null))
);
create index billing_plans_student_idx on public.billing_plans(school_id, student_id, status);
create trigger billing_plans_set_updated_at before update on public.billing_plans
for each row execute function private.set_updated_at();

create table public.billing_plan_changes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  billing_plan_id uuid not null,
  changed_by uuid not null references auth.users(id) on delete restrict,
  change_reason text not null,
  previous_values jsonb not null,
  new_values jsonb not null,
  changed_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, billing_plan_id) references public.billing_plans(school_id, id) on delete restrict
);
create index billing_plan_changes_history_idx on public.billing_plan_changes(school_id, billing_plan_id, changed_at desc);

create table public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  code text not null,
  name text not null,
  category_type text not null check (category_type in ('revenue','expense','transfer','adjustment')),
  parent_category_id uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, code),
  foreign key (school_id, parent_category_id) references public.finance_categories(school_id, id) on delete restrict
);
create trigger finance_categories_set_updated_at before update on public.finance_categories
for each row execute function private.set_updated_at();

create table public.receivable_charges (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  student_id uuid not null,
  billing_plan_id uuid,
  category_id uuid,
  reference_code text,
  competence date not null,
  description text not null,
  charge_type text not null check (charge_type in ('tuition','enrollment_fee','materials','activity','transport','meal','other')),
  gross_amount numeric(12,2) not null check (gross_amount > 0),
  discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  fee_amount numeric(12,2) not null default 0 check (fee_amount >= 0),
  due_on date not null,
  status text not null default 'draft' check (status in ('draft','issued','partially_paid','paid','overdue','void')),
  issued_at timestamptz,
  voided_at timestamptz,
  void_reason text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, reference_code),
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  foreign key (school_id, billing_plan_id) references public.billing_plans(school_id, id) on delete restrict,
  foreign key (school_id, category_id) references public.finance_categories(school_id, id) on delete restrict,
  check (discount_amount < gross_amount + fee_amount),
  check (status <> 'issued' or issued_at is not null),
  check (status <> 'void' or (voided_at is not null and length(trim(void_reason)) > 0))
);
create index receivable_charges_student_due_idx on public.receivable_charges(school_id, student_id, due_on, status);
create index receivable_charges_competence_idx on public.receivable_charges(school_id, competence, status);
create trigger receivable_charges_set_updated_at before update on public.receivable_charges
for each row execute function private.set_updated_at();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  receipt_number text not null,
  student_id uuid not null,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'BRL' check (currency = 'BRL'),
  payment_method text not null check (payment_method in ('pix','bank_slip','cash','bank_transfer','credit_card','debit_card','other')),
  provider text,
  provider_reference text,
  status text not null default 'pending' check (status in ('pending','confirmed','failed','cancelled')),
  paid_at timestamptz,
  confirmed_at timestamptz,
  confirmed_by uuid references auth.users(id) on delete restrict,
  receipt_object_key text,
  note text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, receipt_number),
  unique (school_id, provider, provider_reference),
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  check (status <> 'confirmed' or (paid_at is not null and confirmed_at is not null and confirmed_by is not null))
);
create index payments_student_date_idx on public.payments(school_id, student_id, paid_at desc);
create trigger payments_set_updated_at before update on public.payments
for each row execute function private.set_updated_at();

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  payment_id uuid not null,
  receivable_charge_id uuid not null,
  amount numeric(12,2) not null check (amount > 0),
  allocated_at timestamptz not null default now(),
  allocated_by uuid not null references auth.users(id) on delete restrict,
  unique (school_id, id),
  unique (school_id, payment_id, receivable_charge_id),
  foreign key (school_id, payment_id) references public.payments(school_id, id) on delete restrict,
  foreign key (school_id, receivable_charge_id) references public.receivable_charges(school_id, id) on delete restrict
);
create index payment_allocations_charge_idx on public.payment_allocations(school_id, receivable_charge_id);

create table public.payment_reversals (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  payment_allocation_id uuid not null,
  amount numeric(12,2) not null check (amount > 0),
  reason text not null,
  status text not null default 'requested' check (status in ('requested','confirmed','rejected')),
  requested_by uuid not null references auth.users(id) on delete restrict,
  requested_at timestamptz not null default now(),
  confirmed_by uuid references auth.users(id) on delete restrict,
  confirmed_at timestamptz,
  unique (school_id, id),
  foreign key (school_id, payment_allocation_id) references public.payment_allocations(school_id, id) on delete restrict,
  check (status <> 'confirmed' or (confirmed_by is not null and confirmed_at is not null))
);
create index payment_reversals_allocation_idx on public.payment_reversals(school_id, payment_allocation_id, status);

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  legal_name text not null,
  display_name text,
  tax_identifier text,
  email text,
  phone text,
  address jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id)
);
create trigger vendors_set_updated_at before update on public.vendors
for each row execute function private.set_updated_at();

create table public.payables (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  vendor_id uuid,
  category_id uuid,
  document_number text,
  description text not null,
  competence date not null,
  amount numeric(12,2) not null check (amount > 0),
  due_on date not null,
  status text not null default 'draft' check (status in ('draft','approved','partially_paid','paid','overdue','cancelled')),
  approved_by uuid references auth.users(id) on delete restrict,
  approved_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, vendor_id) references public.vendors(school_id, id) on delete restrict,
  foreign key (school_id, category_id) references public.finance_categories(school_id, id) on delete restrict,
  check (status <> 'approved' or (approved_by is not null and approved_at is not null))
);
create index payables_due_idx on public.payables(school_id, due_on, status);
create trigger payables_set_updated_at before update on public.payables
for each row execute function private.set_updated_at();

create table public.payable_payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  payable_id uuid not null,
  amount numeric(12,2) not null check (amount > 0),
  paid_at timestamptz not null,
  payment_method text not null check (payment_method in ('pix','bank_slip','cash','bank_transfer','credit_card','debit_card','other')),
  provider_reference text,
  receipt_object_key text,
  status text not null default 'confirmed' check (status in ('pending','confirmed','reversed')),
  paid_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, payable_id) references public.payables(school_id, id) on delete restrict
);
create index payable_payments_payable_idx on public.payable_payments(school_id, payable_id, paid_at);

create table public.cash_accounts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  code text not null,
  name text not null,
  account_type text not null check (account_type in ('cash','bank','payment_provider','other')),
  opening_balance numeric(12,2) not null default 0,
  opening_balance_date date not null,
  bank_name text,
  account_reference text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, code)
);
create trigger cash_accounts_set_updated_at before update on public.cash_accounts
for each row execute function private.set_updated_at();

create table public.cash_transactions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  cash_account_id uuid not null,
  category_id uuid,
  direction text not null check (direction in ('inflow','outflow')),
  amount numeric(12,2) not null check (amount > 0),
  occurred_at timestamptz not null,
  description text not null,
  source_type text not null check (source_type in ('payment','payable_payment','refund','adjustment','transfer')),
  source_id uuid,
  reference text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, source_type, source_id),
  foreign key (school_id, cash_account_id) references public.cash_accounts(school_id, id) on delete restrict,
  foreign key (school_id, category_id) references public.finance_categories(school_id, id) on delete restrict
);
create index cash_transactions_account_date_idx on public.cash_transactions(school_id, cash_account_id, occurred_at);

create table public.bank_statement_lines (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  cash_account_id uuid not null,
  external_line_id text,
  occurred_at timestamptz not null,
  description text not null,
  signed_amount numeric(12,2) not null check (signed_amount <> 0),
  external_reference text,
  imported_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, cash_account_id, external_line_id),
  foreign key (school_id, cash_account_id) references public.cash_accounts(school_id, id) on delete restrict
);
create index bank_statement_lines_unmatched_idx on public.bank_statement_lines(school_id, cash_account_id, occurred_at);

create table public.bank_reconciliation_matches (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  bank_statement_line_id uuid not null,
  cash_transaction_id uuid not null,
  matched_by uuid not null references auth.users(id) on delete restrict,
  matched_at timestamptz not null default now(),
  match_note text,
  unique (school_id, id),
  unique (school_id, bank_statement_line_id),
  unique (school_id, cash_transaction_id),
  foreign key (school_id, bank_statement_line_id) references public.bank_statement_lines(school_id, id) on delete restrict,
  foreign key (school_id, cash_transaction_id) references public.cash_transactions(school_id, id) on delete restrict
);

create view public.receivable_balances with (security_invoker = true) as
select
  c.school_id,
  c.id as charge_id,
  c.student_id,
  c.billing_plan_id,
  c.competence,
  c.description,
  c.charge_type,
  c.gross_amount - c.discount_amount + c.fee_amount as total_amount,
  coalesce(paid.amount_paid, 0)::numeric(12,2) as amount_paid,
  greatest(0, c.gross_amount - c.discount_amount + c.fee_amount - coalesce(paid.amount_paid, 0))::numeric(12,2) as balance,
  c.due_on,
  case
    when c.status = 'void' then 'void'
    when c.status = 'draft' then 'draft'
    when greatest(0, c.gross_amount - c.discount_amount + c.fee_amount - coalesce(paid.amount_paid, 0)) = 0 then 'paid'
    when coalesce(paid.amount_paid, 0) > 0 then 'partially_paid'
    when c.due_on < current_date then 'overdue'
    else 'issued'
  end as derived_status
from public.receivable_charges c
left join lateral (
  select sum(a.amount - coalesce(r.reversed_amount, 0)) as amount_paid
  from public.payment_allocations a
  join public.payments p on p.school_id = a.school_id and p.id = a.payment_id
  left join lateral (
    select sum(pr.amount) as reversed_amount
    from public.payment_reversals pr
    where pr.school_id = a.school_id
      and pr.payment_allocation_id = a.id
      and pr.status = 'confirmed'
  ) r on true
  where a.school_id = c.school_id
    and a.receivable_charge_id = c.id
    and p.status = 'confirmed'
) paid on true;

create view public.payable_balances with (security_invoker = true) as
select
  b.school_id,
  b.id as payable_id,
  b.vendor_id,
  b.description,
  b.competence,
  b.amount as total_amount,
  coalesce(sum(case when p.status = 'confirmed' then p.amount else 0 end), 0)::numeric(12,2) as amount_paid,
  greatest(0, b.amount - coalesce(sum(case when p.status = 'confirmed' then p.amount else 0 end), 0))::numeric(12,2) as balance,
  b.due_on,
  b.status
from public.payables b
left join public.payable_payments p
  on p.school_id = b.school_id and p.payable_id = b.id
group by b.school_id, b.id, b.vendor_id, b.description, b.competence, b.amount, b.due_on, b.status;

comment on table public.billing_plans is 'Contractual recurring terms. Changes are separately recorded in billing_plan_changes.';
comment on table public.receivable_charges is 'Amounts owed by a student; paid amount and balance are derived from confirmed payment allocations and reversals.';
comment on table public.payments is 'A receipt header. Allocations connect one receipt to one or more charges; provider integration is a separate adapter.';
comment on table public.cash_transactions is 'Cashbook ledger; transaction rows are intended to be append-only and reconciled to bank statement lines.';
comment on view public.receivable_balances is 'Derived account-receivable balances. Read through invoker security and table RLS.';
