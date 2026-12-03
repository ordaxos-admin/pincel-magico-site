-- Academic operations: staffing assignments, timetable, class diary, attendance,
-- assignments, assessments, grade books, early-childhood development and report cards.

create table public.staff_class_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  staff_id uuid not null,
  class_id uuid not null,
  academic_year_id uuid not null,
  assignment_role text not null check (assignment_role in ('teacher','coordinator','assistant','substitute')),
  starts_on date not null,
  ends_on date,
  status text not null default 'active' check (status in ('active','ended','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, staff_id) references public.staff_profiles(school_id, id) on delete restrict,
  foreign key (school_id, class_id) references public.school_classes(school_id, id) on delete restrict,
  foreign key (school_id, academic_year_id) references public.academic_years(school_id, id) on delete restrict,
  check (ends_on is null or ends_on >= starts_on)
);
create index staff_class_assignments_staff_idx on public.staff_class_assignments(school_id, staff_id, status);
create index staff_class_assignments_class_idx on public.staff_class_assignments(school_id, class_id, status);
create trigger staff_class_assignments_set_updated_at before update on public.staff_class_assignments
for each row execute function private.set_updated_at();

create table public.class_subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  class_id uuid not null,
  subject_id uuid not null,
  teacher_staff_id uuid,
  weekly_minutes integer check (weekly_minutes is null or weekly_minutes between 1 and 2400),
  status text not null default 'active' check (status in ('active','inactive')),
  starts_on date,
  ends_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, class_id, subject_id, teacher_staff_id),
  foreign key (school_id, class_id) references public.school_classes(school_id, id) on delete restrict,
  foreign key (school_id, subject_id) references public.subjects(school_id, id) on delete restrict,
  foreign key (school_id, teacher_staff_id) references public.staff_profiles(school_id, id) on delete restrict,
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create index class_subjects_class_idx on public.class_subjects(school_id, class_id, status);
create trigger class_subjects_set_updated_at before update on public.class_subjects
for each row execute function private.set_updated_at();

create table public.timetable_slots (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  academic_year_id uuid not null,
  class_subject_id uuid not null,
  weekday smallint not null check (weekday between 1 and 7),
  starts_at time not null,
  ends_at time not null,
  room text,
  valid_from date not null,
  valid_until date,
  status text not null default 'active' check (status in ('active','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, academic_year_id) references public.academic_years(school_id, id) on delete restrict,
  foreign key (school_id, class_subject_id) references public.class_subjects(school_id, id) on delete restrict,
  check (ends_at > starts_at),
  check (valid_until is null or valid_until >= valid_from)
);
create index timetable_class_weekday_idx on public.timetable_slots(school_id, academic_year_id, weekday, starts_at);
create trigger timetable_slots_set_updated_at before update on public.timetable_slots
for each row execute function private.set_updated_at();

create table public.lesson_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  class_id uuid not null,
  class_subject_id uuid not null,
  timetable_slot_id uuid,
  teacher_staff_id uuid not null,
  academic_term_id uuid not null,
  session_date date not null,
  starts_at time not null,
  ends_at time not null,
  status text not null default 'planned' check (status in ('planned','taught','cancelled','rescheduled')),
  lesson_topic text,
  lesson_content text,
  learning_objectives jsonb not null default '[]'::jsonb,
  teacher_notes text,
  recorded_by uuid references auth.users(id) on delete restrict,
  recorded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, class_id) references public.school_classes(school_id, id) on delete restrict,
  foreign key (school_id, class_subject_id) references public.class_subjects(school_id, id) on delete restrict,
  foreign key (school_id, timetable_slot_id) references public.timetable_slots(school_id, id) on delete restrict,
  foreign key (school_id, teacher_staff_id) references public.staff_profiles(school_id, id) on delete restrict,
  foreign key (school_id, academic_term_id) references public.academic_terms(school_id, id) on delete restrict,
  check (ends_at > starts_at),
  check (status <> 'taught' or recorded_at is not null)
);
create index lesson_sessions_class_date_idx on public.lesson_sessions(school_id, class_id, session_date);
create index lesson_sessions_teacher_date_idx on public.lesson_sessions(school_id, teacher_staff_id, session_date);
create trigger lesson_sessions_set_updated_at before update on public.lesson_sessions
for each row execute function private.set_updated_at();

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  lesson_session_id uuid not null,
  class_id uuid not null,
  student_id uuid not null,
  status text not null check (status in ('present','absent','excused_absence','late')),
  minutes_present integer not null default 0 check (minutes_present >= 0),
  justification text,
  evidence_document_id uuid,
  marked_by uuid not null references auth.users(id) on delete restrict,
  marked_at timestamptz not null default now(),
  corrected_by uuid references auth.users(id) on delete restrict,
  corrected_at timestamptz,
  correction_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, lesson_session_id, student_id),
  foreign key (school_id, lesson_session_id) references public.lesson_sessions(school_id, id) on delete restrict,
  foreign key (school_id, class_id) references public.school_classes(school_id, id) on delete restrict,
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  foreign key (school_id, evidence_document_id) references public.student_documents(school_id, id) on delete restrict,
  check ((corrected_at is null and corrected_by is null and correction_reason is null)
      or (corrected_at is not null and corrected_by is not null and length(trim(correction_reason)) > 0))
);
create index attendance_student_date_idx on public.attendance_records(school_id, student_id, marked_at);
create index attendance_class_session_idx on public.attendance_records(school_id, class_id, lesson_session_id);
create trigger attendance_records_set_updated_at before update on public.attendance_records
for each row execute function private.set_updated_at();

create table public.lesson_diary_entries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  lesson_session_id uuid not null,
  teacher_staff_id uuid not null,
  content_summary text not null,
  learning_objectives jsonb not null default '[]'::jsonb,
  learning_evidence jsonb not null default '[]'::jsonb,
  homework text,
  status text not null default 'draft' check (status in ('draft','submitted','approved','returned')),
  submitted_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  review_feedback text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, lesson_session_id),
  foreign key (school_id, lesson_session_id) references public.lesson_sessions(school_id, id) on delete restrict,
  foreign key (school_id, teacher_staff_id) references public.staff_profiles(school_id, id) on delete restrict,
  check (status = 'draft' or submitted_at is not null)
);
create trigger lesson_diary_entries_set_updated_at before update on public.lesson_diary_entries
for each row execute function private.set_updated_at();

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  class_id uuid not null,
  class_subject_id uuid,
  created_by_staff_id uuid not null,
  title text not null,
  instructions text not null default '',
  available_at timestamptz,
  due_at timestamptz,
  attachment_object_key text,
  status text not null default 'draft' check (status in ('draft','published','closed','cancelled')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, class_id) references public.school_classes(school_id, id) on delete restrict,
  foreign key (school_id, class_subject_id) references public.class_subjects(school_id, id) on delete restrict,
  foreign key (school_id, created_by_staff_id) references public.staff_profiles(school_id, id) on delete restrict,
  check (due_at is null or available_at is null or due_at >= available_at),
  check (status <> 'published' or published_at is not null)
);
create index assignments_class_due_idx on public.assignments(school_id, class_id, due_at, status);
create trigger assignments_set_updated_at before update on public.assignments
for each row execute function private.set_updated_at();

create table public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  assignment_id uuid not null,
  student_id uuid not null,
  submitted_at timestamptz,
  submission_text text,
  attachment_object_key text,
  status text not null default 'pending' check (status in ('pending','submitted','late','graded','returned')),
  score numeric(7,2),
  feedback text,
  reviewed_by_staff_id uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, assignment_id, student_id),
  foreign key (school_id, assignment_id) references public.assignments(school_id, id) on delete restrict,
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  foreign key (school_id, reviewed_by_staff_id) references public.staff_profiles(school_id, id) on delete restrict,
  check (status not in ('submitted','late','graded','returned') or submitted_at is not null)
);
create index assignment_submissions_student_idx on public.assignment_submissions(school_id, student_id, status);
create trigger assignment_submissions_set_updated_at before update on public.assignment_submissions
for each row execute function private.set_updated_at();

create table public.grading_schemes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  education_stage_id uuid not null,
  academic_year_id uuid not null,
  name text not null,
  pass_score numeric(7,2),
  minimum_attendance_percent numeric(5,2),
  recovery_enabled boolean not null default false,
  rounding_scale smallint not null default 2 check (rounding_scale between 0 and 4),
  approval_policy jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','active','retired')),
  approved_by uuid references auth.users(id) on delete restrict,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, education_stage_id, academic_year_id, name),
  foreign key (school_id, education_stage_id) references public.education_stages(school_id, id) on delete restrict,
  foreign key (school_id, academic_year_id) references public.academic_years(school_id, id) on delete restrict,
  check (pass_score is null or pass_score >= 0),
  check (minimum_attendance_percent is null or minimum_attendance_percent between 0 and 100),
  check (status <> 'active' or (approved_by is not null and approved_at is not null))
);
create trigger grading_schemes_set_updated_at before update on public.grading_schemes
for each row execute function private.set_updated_at();

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  class_id uuid not null,
  class_subject_id uuid not null,
  academic_term_id uuid not null,
  grading_scheme_id uuid,
  title text not null,
  assessment_type text not null check (assessment_type in ('regular','diagnostic','parallel_recovery','final_recovery','other')),
  scheduled_on date,
  weight numeric(8,3) not null default 1 check (weight > 0),
  maximum_score numeric(7,2) not null default 10 check (maximum_score > 0),
  status text not null default 'planned' check (status in ('planned','applied','closed','cancelled')),
  created_by_staff_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, class_id) references public.school_classes(school_id, id) on delete restrict,
  foreign key (school_id, class_subject_id) references public.class_subjects(school_id, id) on delete restrict,
  foreign key (school_id, academic_term_id) references public.academic_terms(school_id, id) on delete restrict,
  foreign key (school_id, grading_scheme_id) references public.grading_schemes(school_id, id) on delete restrict,
  foreign key (school_id, created_by_staff_id) references public.staff_profiles(school_id, id) on delete restrict
);
create index assessments_class_term_idx on public.assessments(school_id, class_id, academic_term_id, status);
create trigger assessments_set_updated_at before update on public.assessments
for each row execute function private.set_updated_at();

create table public.grade_entries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  assessment_id uuid not null,
  student_id uuid not null,
  score numeric(7,2) not null check (score >= 0),
  feedback text,
  entered_by_staff_id uuid not null,
  entered_at timestamptz not null default now(),
  updated_by_staff_id uuid,
  updated_at timestamptz not null default now(),
  change_reason text,
  unique (school_id, id),
  unique (school_id, assessment_id, student_id),
  foreign key (school_id, assessment_id) references public.assessments(school_id, id) on delete restrict,
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  foreign key (school_id, entered_by_staff_id) references public.staff_profiles(school_id, id) on delete restrict,
  foreign key (school_id, updated_by_staff_id) references public.staff_profiles(school_id, id) on delete restrict
);
create index grade_entries_student_idx on public.grade_entries(school_id, student_id, assessment_id);
create trigger grade_entries_set_updated_at before update on public.grade_entries
for each row execute function private.set_updated_at();

create table public.student_development_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  student_id uuid not null,
  academic_term_id uuid not null,
  class_id uuid not null,
  recorded_by_staff_id uuid not null,
  developmental_area text not null,
  observation text not null,
  evidence_object_key text,
  family_visible boolean not null default false,
  status text not null default 'draft' check (status in ('draft','reviewed','published')),
  recorded_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  foreign key (school_id, academic_term_id) references public.academic_terms(school_id, id) on delete restrict,
  foreign key (school_id, class_id) references public.school_classes(school_id, id) on delete restrict,
  foreign key (school_id, recorded_by_staff_id) references public.staff_profiles(school_id, id) on delete restrict
);
create index student_development_term_idx on public.student_development_records(school_id, student_id, academic_term_id, status);
create trigger student_development_records_set_updated_at before update on public.student_development_records
for each row execute function private.set_updated_at();

create table public.student_report_cards (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  student_id uuid not null,
  class_id uuid not null,
  academic_year_id uuid not null,
  academic_term_id uuid not null,
  education_stage_id uuid not null,
  grading_scheme_id uuid,
  revision integer not null default 1 check (revision > 0),
  status text not null default 'draft' check (status in ('draft','published','reopened','superseded')),
  final_result text check (final_result is null or final_result in ('approved','retained','recovery','progressing','not_applicable','pending')),
  attendance_total_minutes integer,
  attendance_absent_minutes integer,
  attendance_percent numeric(5,2),
  published_by uuid references auth.users(id) on delete restrict,
  published_at timestamptz,
  reopened_by uuid references auth.users(id) on delete restrict,
  reopened_at timestamptz,
  reopen_reason text,
  snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, student_id, academic_term_id, revision),
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  foreign key (school_id, class_id) references public.school_classes(school_id, id) on delete restrict,
  foreign key (school_id, academic_year_id) references public.academic_years(school_id, id) on delete restrict,
  foreign key (school_id, academic_term_id) references public.academic_terms(school_id, id) on delete restrict,
  foreign key (school_id, education_stage_id) references public.education_stages(school_id, id) on delete restrict,
  foreign key (school_id, grading_scheme_id) references public.grading_schemes(school_id, id) on delete restrict,
  check (attendance_percent is null or attendance_percent between 0 and 100),
  check (status <> 'published' or (published_by is not null and published_at is not null)),
  check (status <> 'reopened' or (reopened_by is not null and reopened_at is not null and length(trim(reopen_reason)) > 0))
);
create index student_report_cards_lookup_idx on public.student_report_cards(school_id, student_id, academic_year_id, academic_term_id, status);
create trigger student_report_cards_set_updated_at before update on public.student_report_cards
for each row execute function private.set_updated_at();

create table public.report_card_subject_results (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  report_card_id uuid not null,
  subject_id uuid not null,
  final_average numeric(7,2),
  result_status text not null check (result_status in ('approved','retained','recovery','in_progress','not_applicable','pending')),
  assessment_count integer not null default 0 check (assessment_count >= 0),
  pending_assessment_count integer not null default 0 check (pending_assessment_count >= 0),
  teacher_observation text,
  snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, report_card_id, subject_id),
  foreign key (school_id, report_card_id) references public.student_report_cards(school_id, id) on delete restrict,
  foreign key (school_id, subject_id) references public.subjects(school_id, id) on delete restrict
);

comment on table public.lesson_sessions is 'One real scheduled or delivered class session. Attendance and diary attach to this record.';
comment on table public.attendance_records is 'Attendance per student and lesson session; daily totals are derived from counted lesson minutes.';
comment on table public.grading_schemes is 'School-approved grading policy. Publication is blocked until the rules are explicitly configured and approved.';
comment on table public.student_development_records is 'Narrative assessment for early childhood; not converted into numeric grades by default.';
comment on table public.student_report_cards is 'Frozen publication history. Reopening requires actor, timestamp and reason; published revisions are retained.';
