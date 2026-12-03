-- Finance, administration, communication, library and operations RLS.

alter table public.billing_plans enable row level security;
alter table public.billing_plan_changes enable row level security;
alter table public.finance_categories enable row level security;
alter table public.receivable_charges enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.payment_reversals enable row level security;
alter table public.vendors enable row level security;
alter table public.payables enable row level security;
alter table public.payable_payments enable row level security;
alter table public.cash_accounts enable row level security;
alter table public.cash_transactions enable row level security;
alter table public.bank_statement_lines enable row level security;
alter table public.bank_reconciliation_matches enable row level security;
alter table public.school_calendar_events enable row level security;
alter table public.school_communications enable row level security;
alter table public.communication_recipients enable row level security;
alter table public.family_messages enable row level security;
alter table public.staff_contracts enable row level security;
alter table public.staff_absences enable row level security;
alter table public.library_titles enable row level security;
alter table public.library_copies enable row level security;
alter table public.library_loans enable row level security;
alter table public.school_assets enable row level security;
alter table public.maintenance_tickets enable row level security;
alter table public.school_settings enable row level security;
alter table public.school_audit_events enable row level security;

create policy billing_plans_finance_or_guardian_read on public.billing_plans
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','finance'])
  or private.is_guardian_financial(school_id,student_id)
);
create policy billing_plans_finance_manage on public.billing_plans
for all to authenticated using (private.has_school_role(school_id,array['school_admin','finance']))
with check (private.has_school_role(school_id,array['school_admin','finance']));

create policy billing_plan_changes_finance_read on public.billing_plan_changes
for select to authenticated using (private.has_school_role(school_id,array['school_admin','finance']));
create policy billing_plan_changes_finance_insert on public.billing_plan_changes
for insert to authenticated with check (private.has_school_role(school_id,array['school_admin','finance']));

create policy finance_categories_finance_read on public.finance_categories
for select to authenticated using (private.has_school_role(school_id,array['school_admin','finance']));
create policy finance_categories_admin_manage on public.finance_categories
for all to authenticated using (private.has_school_role(school_id,array['school_admin']))
with check (private.has_school_role(school_id,array['school_admin']));


create policy receivable_charges_finance_read on public.receivable_charges
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','finance'])
  or private.is_guardian_financial(school_id,student_id)
);
create policy receivable_charges_finance_draft_insert on public.receivable_charges
for insert to authenticated with check (
  private.has_school_role(school_id,array['school_admin','finance'])
  and created_by=(select auth.uid())
  and status='draft'
  and issued_at is null
);

create policy payments_finance_or_guardian_read on public.payments
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','finance'])
  or private.is_guardian_financial(school_id,student_id)
);
create policy payments_finance_pending_insert on public.payments
for insert to authenticated with check (
  private.has_school_role(school_id,array['school_admin','finance'])
  and created_by=(select auth.uid())
  and status='pending'
  and paid_at is null
  and confirmed_at is null
  and confirmed_by is null
);

create policy payment_allocations_finance_or_guardian_read on public.payment_allocations
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','finance'])
  or exists (
    select 1 from public.receivable_charges c
    where c.school_id=payment_allocations.school_id
      and c.id=payment_allocations.receivable_charge_id
      and private.is_guardian_financial(c.school_id,c.student_id)
  )
);
-- Allocations are inserted only by the transactional payment-confirmation function.

create policy payment_reversals_finance_or_guardian_read on public.payment_reversals
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','finance'])
  or exists (
    select 1
    from public.payment_allocations a
    join public.receivable_charges c on c.school_id=a.school_id and c.id=a.receivable_charge_id
    where a.school_id=payment_reversals.school_id
      and a.id=payment_reversals.payment_allocation_id
      and private.is_guardian_financial(c.school_id,c.student_id)
  )
);
-- Reversals are requested and confirmed through a transactional service; no direct client insert.

create policy vendors_finance_read on public.vendors
for select to authenticated using (private.has_school_role(school_id,array['school_admin','finance']));
create policy vendors_finance_manage on public.vendors
for all to authenticated using (private.has_school_role(school_id,array['school_admin','finance']))
with check (private.has_school_role(school_id,array['school_admin','finance']));

create policy payables_finance_read on public.payables
for select to authenticated using (private.has_school_role(school_id,array['school_admin','finance']));
create policy payables_finance_draft_insert on public.payables
for insert to authenticated with check (
  private.has_school_role(school_id,array['school_admin','finance'])
  and created_by=(select auth.uid())
  and status='draft'
  and approved_at is null
  and approved_by is null
);

create policy payable_payments_finance_read on public.payable_payments
for select to authenticated using (private.has_school_role(school_id,array['school_admin','finance']));
-- Payable settlements are created only by a transactional service that checks the remaining balance.

create policy cash_accounts_finance_read on public.cash_accounts
for select to authenticated using (private.has_school_role(school_id,array['school_admin','finance']));
create policy cash_accounts_finance_manage on public.cash_accounts
for all to authenticated using (private.has_school_role(school_id,array['school_admin','finance']))
with check (private.has_school_role(school_id,array['school_admin','finance']));

create policy cash_transactions_finance_read on public.cash_transactions
for select to authenticated using (private.has_school_role(school_id,array['school_admin','finance']));
-- Cashbook entries are append-only and must be created by verified receipt/payment workflows.

create policy bank_statement_lines_finance_read on public.bank_statement_lines
for select to authenticated using (private.has_school_role(school_id,array['school_admin','finance']));
-- Statement imports use a trusted server-side importer, not direct client inserts.

create policy bank_reconciliation_matches_finance_read on public.bank_reconciliation_matches
for select to authenticated using (private.has_school_role(school_id,array['school_admin','finance']));
-- Reconciliation matches are written only after server-side amount/reference validation.

-- Calendar and communication.
create policy school_calendar_member_read on public.school_calendar_events
for select to authenticated using (
  private.is_school_member(school_id)
  and (
    status='published'
    or private.has_school_role(school_id,array['school_admin','secretary','coordinator'])
  )
  and (class_id is null or private.can_read_class(school_id,class_id))
);
create policy school_calendar_staff_manage on public.school_calendar_events
for all to authenticated using (private.has_school_role(school_id,array['school_admin','secretary','coordinator']))
with check (private.has_school_role(school_id,array['school_admin','secretary','coordinator']));

create policy school_communications_recipient_read on public.school_communications
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary','coordinator'])
  or exists (
    select 1 from public.communication_recipients r
    where r.school_id=school_communications.school_id
      and r.communication_id=school_communications.id
      and r.recipient_user_id=(select auth.uid())
  )
  or (class_id is not null and private.is_staff_assigned_to_class(school_id,class_id))
);
create policy school_communications_staff_manage on public.school_communications
for all to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or (class_id is not null and private.is_staff_assigned_to_class(school_id,class_id))
)
with check (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or (class_id is not null and private.is_staff_assigned_to_class(school_id,class_id))
);

create policy communication_recipients_recipient_read on public.communication_recipients
for select to authenticated using (
  recipient_user_id=(select auth.uid())
  or private.has_school_role(school_id,array['school_admin','secretary','coordinator'])
);
create policy communication_recipients_staff_manage on public.communication_recipients
for all to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or exists (
    select 1 from public.school_communications c
    where c.school_id=communication_recipients.school_id
      and c.id=communication_recipients.communication_id
      and c.class_id is not null
      and private.is_staff_assigned_to_class(c.school_id,c.class_id)
  )
)
with check (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or exists (
    select 1 from public.school_communications c
    where c.school_id=communication_recipients.school_id
      and c.id=communication_recipients.communication_id
      and c.class_id is not null
      and private.is_staff_assigned_to_class(c.school_id,c.class_id)
  )
);

create policy family_messages_participant_read on public.family_messages
for select to authenticated using (
  sender_user_id=(select auth.uid())
  or recipient_user_id=(select auth.uid())
  or private.has_school_role(school_id,array['school_admin','secretary'])
);
create policy family_messages_linked_insert on public.family_messages
for insert to authenticated with check (
  sender_user_id=(select auth.uid())
  and student_id is not null
  and private.is_school_member(school_id)
  and (
    exists (
      select 1 from public.school_memberships m
      where m.school_id=family_messages.school_id
        and m.user_id=family_messages.recipient_user_id
        and m.status='active'
        and m.role in ('school_admin','secretary','coordinator','teacher')
    )
    or exists (
      select 1
      from public.school_contacts c
      join public.student_guardians sg
        on sg.school_id=c.school_id and sg.contact_id=c.id
      where c.school_id=family_messages.school_id
        and c.portal_user_id=family_messages.recipient_user_id
        and c.contact_status='active'
        and sg.student_id=family_messages.student_id
        and sg.status='active'
    )
  )
  and (
    private.has_school_role(school_id,array['school_admin','secretary','coordinator'])
    or (
      private.has_school_role(school_id,array['teacher'])
      and exists (
        select 1 from public.student_class_enrollments e
        where e.school_id=family_messages.school_id
          and e.student_id=family_messages.student_id
          and e.status='active'
          and e.starts_on<=current_date
          and (e.ends_on is null or e.ends_on>=current_date)
          and private.is_staff_assigned_to_class(e.school_id,e.class_id)
      )
    )
    or private.is_student_self(school_id,student_id)
    or private.is_guardian_linked(school_id,student_id)
  )
);
create policy family_messages_recipient_update on public.family_messages
for update to authenticated using (
  recipient_user_id=(select auth.uid())
  or private.has_school_role(school_id,array['school_admin','secretary'])
)
with check (
  recipient_user_id=(select auth.uid())
  or private.has_school_role(school_id,array['school_admin','secretary'])
);

-- HR and staff documents: only management can access contracts and absence evidence.
create policy staff_contracts_management_read on public.staff_contracts
for select to authenticated using (private.has_school_role(school_id,array['school_admin','secretary']));
create policy staff_contracts_admin_manage on public.staff_contracts
for all to authenticated using (private.has_school_role(school_id,array['school_admin']))
with check (private.has_school_role(school_id,array['school_admin']));

create policy staff_absences_subject_or_management_read on public.staff_absences
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or exists (
    select 1 from public.staff_profiles sp
    join public.school_memberships m on m.school_id=sp.school_id and m.id=sp.membership_id
    where sp.school_id=staff_absences.school_id and sp.id=staff_absences.staff_id
      and m.user_id=(select auth.uid()) and m.status='active'
  )
);
create policy staff_absences_request_insert on public.staff_absences
for insert to authenticated with check (
  requested_by=(select auth.uid())
  and (
    private.has_school_role(school_id,array['school_admin','secretary'])
    or exists (
      select 1 from public.staff_profiles sp
      join public.school_memberships m on m.school_id=sp.school_id and m.id=sp.membership_id
      where sp.school_id=staff_absences.school_id and sp.id=staff_absences.staff_id
        and m.user_id=(select auth.uid()) and m.status='active'
    )
  )
);
create policy staff_absences_management_update on public.staff_absences
for update to authenticated using (private.has_school_role(school_id,array['school_admin','secretary']))
with check (private.has_school_role(school_id,array['school_admin','secretary']));

-- Library and operations.
create policy library_titles_member_read on public.library_titles
for select to authenticated using (private.is_school_member(school_id));
create policy library_titles_librarian_manage on public.library_titles
for all to authenticated using (private.has_school_role(school_id,array['school_admin','librarian']))
with check (private.has_school_role(school_id,array['school_admin','librarian']));

create policy library_copies_member_read on public.library_copies
for select to authenticated using (private.is_school_member(school_id));
create policy library_copies_librarian_manage on public.library_copies
for all to authenticated using (private.has_school_role(school_id,array['school_admin','librarian']))
with check (private.has_school_role(school_id,array['school_admin','librarian']));

create policy library_loans_linked_read on public.library_loans
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary','librarian'])
  or (student_id is not null and (
    private.is_student_self(school_id,student_id)
    or private.is_guardian_linked(school_id,student_id)
  ))
  or (contact_id is not null and exists (
    select 1 from public.school_contacts c
    where c.school_id=library_loans.school_id and c.id=library_loans.contact_id
      and c.portal_user_id=(select auth.uid())
  ))
  or (staff_id is not null and exists (
    select 1 from public.staff_profiles sp
    join public.school_memberships m on m.school_id=sp.school_id and m.id=sp.membership_id
    where sp.school_id=library_loans.school_id and sp.id=library_loans.staff_id
      and m.user_id=(select auth.uid()) and m.status='active'
  ))
);
create policy library_loans_librarian_manage on public.library_loans
for all to authenticated using (private.has_school_role(school_id,array['school_admin','librarian']))
with check (private.has_school_role(school_id,array['school_admin','librarian']));

create policy school_assets_operations_read on public.school_assets
for select to authenticated using (private.has_school_role(school_id,array['school_admin','operations']));
create policy school_assets_operations_manage on public.school_assets
for all to authenticated using (private.has_school_role(school_id,array['school_admin','operations']))
with check (private.has_school_role(school_id,array['school_admin','operations']));

create policy maintenance_tickets_reporter_or_ops_read on public.maintenance_tickets
for select to authenticated using (
  reported_by=(select auth.uid())
  or private.has_school_role(school_id,array['school_admin','operations'])
);
create policy maintenance_tickets_member_insert on public.maintenance_tickets
for insert to authenticated with check (
  reported_by=(select auth.uid()) and private.is_school_member(school_id)
);
create policy maintenance_tickets_operations_update on public.maintenance_tickets
for update to authenticated using (private.has_school_role(school_id,array['school_admin','operations']))
with check (private.has_school_role(school_id,array['school_admin','operations']));

create policy school_settings_member_read on public.school_settings
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin'])
  or (is_visible_to_members and private.is_school_member(school_id))
);
create policy school_settings_enrollment_policy_secretariat_read on public.school_settings
for select to authenticated using (
  setting_key='enrollment.required_document_types'
  and private.has_school_role(school_id,array['secretary'])
);

create policy school_settings_admin_manage on public.school_settings
for all to authenticated using (private.has_school_role(school_id,array['school_admin']))
with check (private.has_school_role(school_id,array['school_admin']));

-- Append-only records are corrected by compensating events, not rewriting history.
create or replace function private.prevent_append_only_mutation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'This record is append-only. Record a compensating event instead.';
end;
$$;
revoke all on function private.prevent_append_only_mutation() from public,anon,authenticated;
create trigger school_audit_events_append_only
before update or delete on public.school_audit_events
for each row execute function private.prevent_append_only_mutation();
create trigger payment_allocations_append_only
before update or delete on public.payment_allocations
for each row execute function private.prevent_append_only_mutation();
create trigger payment_reversals_append_only
before update or delete on public.payment_reversals
for each row execute function private.prevent_append_only_mutation();
create trigger cash_transactions_append_only
before update or delete on public.cash_transactions
for each row execute function private.prevent_append_only_mutation();
create trigger bank_reconciliation_matches_append_only
before update or delete on public.bank_reconciliation_matches
for each row execute function private.prevent_append_only_mutation();

-- Audit inserts are server-controlled only until a signed event-writing RPC exists.
create policy school_audit_admin_read on public.school_audit_events
for select to authenticated using (private.has_school_role(school_id,array['school_admin']));
