-- School administration: calendar, communication, HR records, library,
-- assets, maintenance and append-only audit events.

create table public.school_calendar_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  academic_year_id uuid,
  class_id uuid,
  title text not null,
  description text,
  event_type text not null check (event_type in ('school_day','holiday','recess','meeting','assessment','event','deadline','other')),
  audience text not null default 'all_school' check (audience in ('all_school','class','staff','guardians','students')),
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  created_by uuid not null references auth.users(id) on delete restrict,
  status text not null default 'published' check (status in ('draft','published','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, academic_year_id) references public.academic_years(school_id, id) on delete restrict,
  foreign key (school_id, class_id) references public.school_classes(school_id, id) on delete restrict,
  check (ends_at is null or ends_at >= starts_at),
  check ((audience = 'class' and class_id is not null) or (audience <> 'class' and class_id is null))
);
create index school_calendar_range_idx on public.school_calendar_events(school_id, starts_at, status);
create trigger school_calendar_events_set_updated_at before update on public.school_calendar_events
for each row execute function private.set_updated_at();

create table public.school_communications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  class_id uuid,
  title text not null,
  body text not null,
  audience text not null check (audience in ('all_school','class','students','guardians','staff')),
  channel text not null default 'portal' check (channel in ('portal','email','whatsapp','sms','push')),
  status text not null default 'draft' check (status in ('draft','scheduled','sending','sent','cancelled','failed')),
  scheduled_at timestamptz,
  sent_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, class_id) references public.school_classes(school_id, id) on delete restrict,
  check ((audience = 'class' and class_id is not null) or (audience <> 'class' and class_id is null)),
  check (status not in ('sent') or sent_at is not null)
);
create index school_communications_feed_idx on public.school_communications(school_id, status, sent_at desc);
create trigger school_communications_set_updated_at before update on public.school_communications
for each row execute function private.set_updated_at();

create table public.communication_recipients (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  communication_id uuid not null,
  recipient_user_id uuid not null references auth.users(id) on delete restrict,
  student_id uuid,
  delivery_status text not null default 'queued' check (delivery_status in ('queued','sent','delivered','read','failed','skipped')),
  provider_message_id text,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  failure_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, communication_id, recipient_user_id),
  foreign key (school_id, communication_id) references public.school_communications(school_id, id) on delete restrict,
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict
);
create index communication_recipients_user_idx on public.communication_recipients(school_id, recipient_user_id, delivery_status);
create trigger communication_recipients_set_updated_at before update on public.communication_recipients
for each row execute function private.set_updated_at();

create table public.family_messages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  student_id uuid,
  sender_user_id uuid not null references auth.users(id) on delete restrict,
  recipient_user_id uuid not null references auth.users(id) on delete restrict,
  subject text not null,
  body text not null,
  status text not null default 'open' check (status in ('open','answered','closed','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  check (sender_user_id <> recipient_user_id)
);
create index family_messages_inbox_idx on public.family_messages(school_id, recipient_user_id, status, created_at desc);
create trigger family_messages_set_updated_at before update on public.family_messages
for each row execute function private.set_updated_at();

create table public.staff_contracts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  staff_id uuid not null,
  contract_type text not null check (contract_type in ('clt','pj','temporary','internship','service','other')),
  starts_on date not null,
  ends_on date,
  workload_minutes_per_week integer check (workload_minutes_per_week is null or workload_minutes_per_week > 0),
  document_object_key text,
  status text not null default 'active' check (status in ('draft','active','ended','cancelled')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, staff_id) references public.staff_profiles(school_id, id) on delete restrict,
  check (ends_on is null or ends_on >= starts_on)
);
create index staff_contracts_staff_idx on public.staff_contracts(school_id, staff_id, status);
create trigger staff_contracts_set_updated_at before update on public.staff_contracts
for each row execute function private.set_updated_at();

create table public.staff_absences (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  staff_id uuid not null,
  absence_type text not null check (absence_type in ('medical','leave','vacation','training','personal','other')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  evidence_object_key text,
  status text not null default 'requested' check (status in ('requested','approved','rejected','cancelled')),
  requested_by uuid not null references auth.users(id) on delete restrict,
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, staff_id) references public.staff_profiles(school_id, id) on delete restrict,
  check (ends_at >= starts_at),
  check (status not in ('approved','rejected') or (reviewed_by is not null and reviewed_at is not null))
);
create index staff_absences_range_idx on public.staff_absences(school_id, staff_id, starts_at, ends_at);
create trigger staff_absences_set_updated_at before update on public.staff_absences
for each row execute function private.set_updated_at();

create table public.library_titles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  isbn text,
  title text not null,
  authors text[] not null default '{}',
  publisher text,
  publication_year integer,
  subject_area text,
  catalog_metadata jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id)
);
create index library_titles_search_idx on public.library_titles(school_id, lower(title));
create trigger library_titles_set_updated_at before update on public.library_titles
for each row execute function private.set_updated_at();

create table public.library_copies (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  title_id uuid not null,
  inventory_code text not null,
  location text,
  status text not null default 'available' check (status in ('available','on_loan','reserved','maintenance','lost','withdrawn')),
  acquired_on date,
  acquisition_cost numeric(12,2) check (acquisition_cost is null or acquisition_cost >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, inventory_code),
  foreign key (school_id, title_id) references public.library_titles(school_id, id) on delete restrict
);
create index library_copies_title_idx on public.library_copies(school_id, title_id, status);
create trigger library_copies_set_updated_at before update on public.library_copies
for each row execute function private.set_updated_at();

create table public.library_loans (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  copy_id uuid not null,
  student_id uuid,
  contact_id uuid,
  staff_id uuid,
  checked_out_at timestamptz not null default now(),
  due_at timestamptz not null,
  returned_at timestamptz,
  status text not null default 'open' check (status in ('open','returned','overdue','lost','cancelled')),
  checked_out_by uuid not null references auth.users(id) on delete restrict,
  returned_to uuid references auth.users(id) on delete restrict,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, copy_id) references public.library_copies(school_id, id) on delete restrict,
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  foreign key (school_id, contact_id) references public.school_contacts(school_id, id) on delete restrict,
  foreign key (school_id, staff_id) references public.staff_profiles(school_id, id) on delete restrict,
  check (num_nonnulls(student_id, contact_id, staff_id) = 1),
  check (due_at >= checked_out_at),
  check (status <> 'returned' or returned_at is not null)
);
create index library_loans_due_idx on public.library_loans(school_id, due_at, status);
create trigger library_loans_set_updated_at before update on public.library_loans
for each row execute function private.set_updated_at();

create table public.school_assets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  asset_code text not null,
  name text not null,
  asset_type text not null,
  location text,
  acquired_on date,
  acquisition_cost numeric(12,2) check (acquisition_cost is null or acquisition_cost >= 0),
  serial_number text,
  status text not null default 'in_use' check (status in ('in_use','available','maintenance','retired','lost')),
  asset_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, asset_code)
);
create index school_assets_status_idx on public.school_assets(school_id, status, asset_type);
create trigger school_assets_set_updated_at before update on public.school_assets
for each row execute function private.set_updated_at();

create table public.maintenance_tickets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  asset_id uuid,
  title text not null,
  description text not null,
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','triaged','scheduled','in_progress','resolved','cancelled')),
  reported_by uuid not null references auth.users(id) on delete restrict,
  assigned_to_staff_id uuid,
  vendor_id uuid,
  opened_at timestamptz not null default now(),
  scheduled_for timestamptz,
  resolved_at timestamptz,
  resolution_note text,
  cost numeric(12,2) check (cost is null or cost >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, asset_id) references public.school_assets(school_id, id) on delete restrict,
  foreign key (school_id, assigned_to_staff_id) references public.staff_profiles(school_id, id) on delete restrict,
  foreign key (school_id, vendor_id) references public.vendors(school_id, id) on delete restrict,
  check (status <> 'resolved' or resolved_at is not null)
);
create index maintenance_tickets_queue_idx on public.maintenance_tickets(school_id, status, priority, opened_at);
create trigger maintenance_tickets_set_updated_at before update on public.maintenance_tickets
for each row execute function private.set_updated_at();

create table public.school_settings (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  setting_key text not null check (setting_key ~ '^[a-z0-9_.-]+$'),
  setting_value jsonb not null,
  is_visible_to_members boolean not null default false,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, setting_key)
);
create trigger school_settings_set_updated_at before update on public.school_settings
for each row execute function private.set_updated_at();

create table public.school_audit_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  sequence_number bigint not null check (sequence_number > 0),
  actor_user_id uuid references auth.users(id) on delete restrict,
  actor_role text,
  event_type text not null,
  entity_type text not null,
  entity_id uuid,
  occurred_at timestamptz not null default now(),
  request_id text,
  metadata jsonb not null default '{}'::jsonb,
  previous_hash text,
  event_hash text not null check (event_hash ~ '^[a-f0-9]{64}$'),
  unique (school_id, id),
  unique (school_id, sequence_number),
  unique (school_id, event_hash)
);
create index school_audit_entity_idx on public.school_audit_events(school_id, entity_type, entity_id, sequence_number desc);
create index school_audit_actor_idx on public.school_audit_events(school_id, actor_user_id, sequence_number desc);

comment on table public.school_communications is 'Communication content. Actual delivery is recorded separately per recipient and provider.';
comment on table public.library_copies is 'Each physical copy has an independent inventory code and loan state.';
comment on table public.school_audit_events is 'Append-only server-side audit chain. Hashes are supplied and verified by the trusted server before insert.';
comment on table public.school_settings is 'School-approved policy/configuration records; academic and financial rules must be reviewed before activation.';
