-- Pincel Magico: canonical institutional, identity, registry and enrollment model.
-- All tenant-owned records carry school_id and use composite foreign keys to prevent cross-school links.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.set_updated_at() from public, anon, authenticated;

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  legal_name text not null,
  display_name text not null,
  status text not null default 'pilot' check (status in ('pilot','active','suspended','inactive')),
  locale text not null default 'pt-BR',
  timezone text not null default 'America/Bahia',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id)
);
create trigger schools_set_updated_at before update on public.schools
for each row execute function private.set_updated_at();

-- A profile is an Auth identity, not a second credential store.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 2 and 160),
  preferred_name text,
  phone text,
  avatar_object_key text,
  status text not null default 'active' check (status in ('active','disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function private.set_updated_at();

create table public.school_memberships (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  role text not null check (role in (
    'school_admin','secretary','coordinator','teacher','finance',
    'librarian','operations','student','guardian'
  )),
  status text not null default 'invited' check (status in ('invited','active','suspended','revoked')),
  invited_by uuid references auth.users(id) on delete set null,
  invited_at timestamptz,
  activated_at timestamptz,
  suspended_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, user_id),
  check (
    (status <> 'invited' or invited_at is not null)
    and (status <> 'active' or activated_at is not null)
    and (status <> 'suspended' or suspended_at is not null)
    and (status <> 'revoked' or revoked_at is not null)
  )
);
create index school_memberships_user_idx on public.school_memberships(user_id, status);
create trigger school_memberships_set_updated_at before update on public.school_memberships
for each row execute function private.set_updated_at();

create table public.education_stages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  code text not null check (code ~ '^[a-z0-9_]+$'),
  name text not null,
  education_level text not null check (education_level in ('early_childhood','elementary')),
  evaluation_mode text not null check (evaluation_mode in ('developmental','numeric','mixed')),
  sequence_order integer not null check (sequence_order > 0),
  attendance_policy jsonb not null default '{}'::jsonb,
  evaluation_policy jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, code),
  unique (school_id, sequence_order)
);
create trigger education_stages_set_updated_at before update on public.education_stages
for each row execute function private.set_updated_at();

create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  label text not null,
  starts_on date not null,
  ends_on date not null,
  status text not null default 'planned' check (status in ('planned','open','closing','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, label),
  check (ends_on >= starts_on)
);
create trigger academic_years_set_updated_at before update on public.academic_years
for each row execute function private.set_updated_at();

create table public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  academic_year_id uuid not null,
  label text not null,
  term_type text not null check (term_type in ('bimester','trimester','semester','annual','custom')),
  sequence_order integer not null check (sequence_order > 0),
  starts_on date not null,
  ends_on date not null,
  status text not null default 'planned' check (status in ('planned','open','closing','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, academic_year_id, sequence_order),
  foreign key (school_id, academic_year_id) references public.academic_years(school_id, id) on delete restrict,
  check (ends_on >= starts_on)
);
create trigger academic_terms_set_updated_at before update on public.academic_terms
for each row execute function private.set_updated_at();

create table public.school_classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  academic_year_id uuid not null,
  education_stage_id uuid not null,
  code text,
  name text not null,
  section text not null default '',
  shift text not null check (shift in ('morning','afternoon','evening','full_time','custom')),
  room text,
  capacity integer check (capacity is null or capacity between 1 and 200),
  status text not null default 'active' check (status in ('active','inactive','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, academic_year_id, name, section),
  foreign key (school_id, academic_year_id) references public.academic_years(school_id, id) on delete restrict,
  foreign key (school_id, education_stage_id) references public.education_stages(school_id, id) on delete restrict
);
create index school_classes_year_stage_idx on public.school_classes(school_id, academic_year_id, education_stage_id, status);
create trigger school_classes_set_updated_at before update on public.school_classes
for each row execute function private.set_updated_at();

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  education_stage_id uuid not null,
  code text,
  name text not null,
  weekly_minutes integer check (weekly_minutes is null or weekly_minutes between 1 and 2400),
  evaluation_mode text not null default 'numeric' check (evaluation_mode in ('developmental','numeric','mixed')),
  status text not null default 'active' check (status in ('active','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, education_stage_id, name),
  foreign key (school_id, education_stage_id) references public.education_stages(school_id, id) on delete restrict
);
create trigger subjects_set_updated_at before update on public.subjects
for each row execute function private.set_updated_at();

create table public.staff_profiles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  membership_id uuid not null,
  employee_code text,
  job_title text not null,
  employment_status text not null default 'active' check (employment_status in ('active','leave','terminated')),
  hired_on date,
  ended_on date,
  workload_minutes_per_week integer check (workload_minutes_per_week is null or workload_minutes_per_week > 0),
  professional_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, membership_id),
  foreign key (school_id, membership_id) references public.school_memberships(school_id, id) on delete restrict,
  check (ended_on is null or hired_on is null or ended_on >= hired_on)
);
create trigger staff_profiles_set_updated_at before update on public.staff_profiles
for each row execute function private.set_updated_at();

create table public.school_contacts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  portal_user_id uuid references auth.users(id) on delete set null,
  full_name text not null check (length(trim(full_name)) between 2 and 160),
  email text,
  phone text,
  contact_status text not null default 'active' check (contact_status in ('active','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  check (email is null or position('@' in email) > 1)
);
create index school_contacts_portal_user_idx on public.school_contacts(school_id, portal_user_id);
create trigger school_contacts_set_updated_at before update on public.school_contacts
for each row execute function private.set_updated_at();

create table public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  portal_user_id uuid references auth.users(id) on delete set null,
  registration_number text,
  full_name text not null check (length(trim(full_name)) between 2 and 160),
  preferred_name text,
  birth_date date,
  education_stage_id uuid,
  record_status text not null default 'active' check (record_status in ('active','inactive','transferred','graduated','cancelled')),
  enrolled_at date,
  left_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, registration_number),
  foreign key (school_id, education_stage_id) references public.education_stages(school_id, id) on delete restrict,
  check (left_at is null or enrolled_at is null or left_at >= enrolled_at)
);
create index students_name_idx on public.students(school_id, lower(full_name));
create index students_portal_user_idx on public.students(school_id, portal_user_id);
create trigger students_set_updated_at before update on public.students
for each row execute function private.set_updated_at();

create table public.student_guardians (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  student_id uuid not null,
  contact_id uuid not null,
  relationship text not null,
  is_legal_responsible boolean not null default false,
  is_financial_responsible boolean not null default false,
  authorized_pickup boolean not null default false,
  can_view_academic boolean not null default true,
  can_view_finance boolean not null default false,
  is_primary boolean not null default false,
  status text not null default 'active' check (status in ('active','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, student_id, contact_id),
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  foreign key (school_id, contact_id) references public.school_contacts(school_id, id) on delete restrict
);
create index student_guardians_contact_idx on public.student_guardians(school_id, contact_id, status);
create trigger student_guardians_set_updated_at before update on public.student_guardians
for each row execute function private.set_updated_at();

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  protocol_number text not null,
  academic_year_id uuid not null,
  education_stage_id uuid not null,
  requested_class_id uuid,
  student_id uuid,
  applicant_full_name text not null,
  applicant_birth_date date,
  status text not null default 'pre_enrollment' check (status in (
    'pre_enrollment','under_review','awaiting_documents','documents_review',
    'approved','confirmed','waitlisted','rejected','cancelled','withdrawn'
  )),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  confirmed_at timestamptz,
  rejection_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, protocol_number),
  foreign key (school_id, academic_year_id) references public.academic_years(school_id, id) on delete restrict,
  foreign key (school_id, education_stage_id) references public.education_stages(school_id, id) on delete restrict,
  foreign key (school_id, requested_class_id) references public.school_classes(school_id, id) on delete restrict,
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  check (status <> 'confirmed' or (student_id is not null and confirmed_at is not null))
);
create index enrollments_work_queue_idx on public.enrollments(school_id, status, requested_at);
create trigger enrollments_set_updated_at before update on public.enrollments
for each row execute function private.set_updated_at();

create table public.enrollment_contacts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  enrollment_id uuid not null,
  contact_id uuid not null,
  relationship text not null,
  is_legal_responsible boolean not null default false,
  is_financial_responsible boolean not null default false,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, enrollment_id, contact_id),
  foreign key (school_id, enrollment_id) references public.enrollments(school_id, id) on delete restrict,
  foreign key (school_id, contact_id) references public.school_contacts(school_id, id) on delete restrict
);

create table public.student_documents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  student_id uuid,
  enrollment_id uuid,
  document_type text not null check (document_type in (
    'birth_certificate','identity_document','proof_of_address','health_record',
    'enrollment_form','student_photo','transfer_record','other'
  )),
  storage_bucket text not null default 'school-private-documents',
  storage_object_key text not null,
  original_file_name text not null,
  mime_type text check (mime_type is null or mime_type in ('application/pdf','image/jpeg','image/png')),
  size_bytes bigint check (size_bytes is null or size_bytes between 1 and 26214400),
  sha256 text check (sha256 is null or sha256 ~ '^[a-f0-9]{64}$'),
  status text not null default 'pending_upload' check (status in ('pending_upload','received','verified','rejected','archived')),
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  uploaded_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  review_reason text,
  archived_by uuid references auth.users(id) on delete restrict,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (storage_bucket, storage_object_key),
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  foreign key (school_id, enrollment_id) references public.enrollments(school_id, id) on delete restrict,
  check ((student_id is not null) <> (enrollment_id is not null)),
  check (
    left(storage_object_key,1) <> '/'
    and position(chr(92) in storage_object_key) = 0
    and position('..' in storage_object_key) = 0
    and position('%2e' in lower(storage_object_key)) = 0
    and position('%2f' in lower(storage_object_key)) = 0
    and position('%5c' in lower(storage_object_key)) = 0
    and position('://' in storage_object_key) = 0
    and position('?' in storage_object_key) = 0
    and position('#' in storage_object_key) = 0
  ),
  check (
    (
      status='pending_upload'
      and mime_type is null and size_bytes is null and sha256 is null and uploaded_at is null
      and reviewed_by is null and reviewed_at is null
      and archived_by is null and archived_at is null
    )
    or (
      status in ('received','verified','rejected','archived')
      and mime_type is not null and size_bytes is not null and sha256 is not null and uploaded_at is not null
      and (status not in ('verified','rejected') or (reviewed_by is not null and reviewed_at is not null))
      and (status <> 'archived' or (archived_by is not null and archived_at is not null))
    )
  )
);
create index student_documents_student_idx on public.student_documents(school_id, student_id, status);
create index student_documents_enrollment_idx on public.student_documents(school_id, enrollment_id, status);
create trigger student_documents_set_updated_at before update on public.student_documents
for each row execute function private.set_updated_at();

create table public.student_class_enrollments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  student_id uuid not null,
  class_id uuid not null,
  enrollment_id uuid,
  starts_on date not null,
  ends_on date,
  status text not null default 'active' check (status in ('active','transferred','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  foreign key (school_id, class_id) references public.school_classes(school_id, id) on delete restrict,
  foreign key (school_id, enrollment_id) references public.enrollments(school_id, id) on delete restrict,
  check (ends_on is null or ends_on >= starts_on)
);
create unique index student_class_one_current_idx on public.student_class_enrollments(school_id, student_id)
where status = 'active' and ends_on is null;
create index student_class_class_roster_idx on public.student_class_enrollments(school_id, class_id, status, starts_on);
create trigger student_class_enrollments_set_updated_at before update on public.student_class_enrollments
for each row execute function private.set_updated_at();

comment on table public.schools is 'Canonical institution record. This deployment is dedicated to Centro Educacional Pincel Magico.';
comment on table public.school_memberships is 'Authoritative role and membership state; never derive roles from route parameters or user-editable metadata.';
comment on table public.education_stages is 'School-approved stage policy; early-childhood developmental records are distinct from numeric grading.';
comment on table public.student_documents is 'Metadata only. Actual bytes belong in a private Storage bucket with Storage RLS.';
comment on table public.student_class_enrollments is 'Dated roster history; a student has at most one current class placement.';
