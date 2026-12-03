-- Academic RLS. Teachers are scoped to active class assignments; students and guardians
-- read only linked student/class data. Raw grades remain staff-only; published report cards
-- are the family-facing academic record.

alter table public.staff_class_assignments enable row level security;
alter table public.class_subjects enable row level security;
alter table public.timetable_slots enable row level security;
alter table public.lesson_sessions enable row level security;
alter table public.attendance_records enable row level security;
alter table public.lesson_diary_entries enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.grading_schemes enable row level security;
alter table public.assessments enable row level security;
alter table public.grade_entries enable row level security;
alter table public.student_development_records enable row level security;
alter table public.student_report_cards enable row level security;
alter table public.report_card_subject_results enable row level security;

create policy staff_class_assignments_authorized_read on public.staff_class_assignments
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary','coordinator'])
  or private.is_staff_assigned_to_class(school_id,class_id)
);
create policy staff_class_assignments_admin_manage on public.staff_class_assignments
for all to authenticated using (private.has_school_role(school_id,array['school_admin','coordinator']))
with check (private.has_school_role(school_id,array['school_admin','coordinator']));

create policy class_subjects_class_read on public.class_subjects
for select to authenticated using (private.can_read_class(school_id,class_id));
create policy class_subjects_admin_manage on public.class_subjects
for all to authenticated using (private.has_school_role(school_id,array['school_admin','coordinator']))
with check (private.has_school_role(school_id,array['school_admin','coordinator']));

create policy timetable_slots_class_read on public.timetable_slots
for select to authenticated using (
  exists (
    select 1 from public.class_subjects cs
    where cs.school_id=timetable_slots.school_id
      and cs.id=timetable_slots.class_subject_id
      and private.can_read_class(cs.school_id,cs.class_id)
  )
);
create policy timetable_slots_staff_manage on public.timetable_slots
for all to authenticated using (
  private.has_school_role(school_id,array['school_admin','coordinator'])
  or exists (
    select 1 from public.class_subjects cs
    where cs.school_id=timetable_slots.school_id
      and cs.id=timetable_slots.class_subject_id
      and private.is_staff_assigned_to_class(cs.school_id,cs.class_id)
  )
)
with check (
  private.has_school_role(school_id,array['school_admin','coordinator'])
  or exists (
    select 1 from public.class_subjects cs
    where cs.school_id=timetable_slots.school_id
      and cs.id=timetable_slots.class_subject_id
      and private.is_staff_assigned_to_class(cs.school_id,cs.class_id)
  )
);

create policy lesson_sessions_class_read on public.lesson_sessions
for select to authenticated using (private.can_read_class(school_id,class_id));
create policy lesson_sessions_staff_manage on public.lesson_sessions
for all to authenticated using (private.can_manage_class(school_id,class_id))
with check (private.can_manage_class(school_id,class_id));

create policy attendance_records_linked_read on public.attendance_records
for select to authenticated using (private.can_read_student(school_id,student_id));
create policy attendance_records_staff_manage on public.attendance_records
for all to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or private.can_manage_class(school_id,class_id)
)
with check (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or private.can_manage_class(school_id,class_id)
);

create policy lesson_diary_staff_read on public.lesson_diary_entries
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin'])
  or exists (
    select 1 from public.lesson_sessions s
    where s.school_id=lesson_diary_entries.school_id
      and s.id=lesson_diary_entries.lesson_session_id
      and private.can_manage_class(s.school_id,s.class_id)
  )
);
create policy lesson_diary_staff_manage on public.lesson_diary_entries
for all to authenticated using (
  private.has_school_role(school_id,array['school_admin'])
  or exists (
    select 1 from public.lesson_sessions s
    where s.school_id=lesson_diary_entries.school_id
      and s.id=lesson_diary_entries.lesson_session_id
      and private.can_manage_class(s.school_id,s.class_id)
  )
)
with check (
  private.has_school_role(school_id,array['school_admin'])
  or exists (
    select 1 from public.lesson_sessions s
    where s.school_id=lesson_diary_entries.school_id
      and s.id=lesson_diary_entries.lesson_session_id
      and private.can_manage_class(s.school_id,s.class_id)
  )
);

create policy assignments_class_read on public.assignments
for select to authenticated using (
  private.can_read_class(school_id,class_id)
  and (status='published' or private.has_school_role(school_id,array['school_admin','coordinator'])
    or private.is_staff_assigned_to_class(school_id,class_id))
);
create policy assignments_staff_manage on public.assignments
for all to authenticated using (private.can_manage_class(school_id,class_id))
with check (private.can_manage_class(school_id,class_id));

create policy assignment_submissions_linked_read on public.assignment_submissions
for select to authenticated using (
  private.is_student_self(school_id,student_id)
  or private.is_guardian_linked(school_id,student_id)
  or private.has_school_role(school_id,array['school_admin','coordinator'])
  or exists (
    select 1 from public.assignments a
    where a.school_id=assignment_submissions.school_id
      and a.id=assignment_submissions.assignment_id
      and private.is_staff_assigned_to_class(a.school_id,a.class_id)
  )
);
create policy assignment_submissions_student_insert on public.assignment_submissions
for insert to authenticated with check (
  private.is_student_self(school_id,student_id)
  or (
    private.has_school_role(school_id,array['guardian'])
    and private.is_guardian_linked(school_id,student_id)
  )
);
create policy assignment_submissions_staff_update on public.assignment_submissions
for update to authenticated using (
  private.has_school_role(school_id,array['school_admin','coordinator'])
  or exists (
    select 1 from public.assignments a
    where a.school_id=assignment_submissions.school_id
      and a.id=assignment_submissions.assignment_id
      and private.is_staff_assigned_to_class(a.school_id,a.class_id)
  )
)
with check (
  private.has_school_role(school_id,array['school_admin','coordinator'])
  or exists (
    select 1 from public.assignments a
    where a.school_id=assignment_submissions.school_id
      and a.id=assignment_submissions.assignment_id
      and private.is_staff_assigned_to_class(a.school_id,a.class_id)
  )
);

create policy grading_schemes_member_read on public.grading_schemes
for select to authenticated using (private.is_school_member(school_id));
create policy grading_schemes_admin_manage on public.grading_schemes
for all to authenticated using (private.has_school_role(school_id,array['school_admin','coordinator']))
with check (private.has_school_role(school_id,array['school_admin','coordinator']));

create policy assessments_class_read on public.assessments
for select to authenticated using (private.can_read_class(school_id,class_id));
create policy assessments_staff_manage on public.assessments
for all to authenticated using (private.can_manage_class(school_id,class_id))
with check (private.can_manage_class(school_id,class_id));

-- Numeric grade entries are staff-only. Students/families read published report card snapshots.
create policy grade_entries_staff_read on public.grade_entries
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin'])
  or exists (
    select 1 from public.assessments a
    where a.school_id=grade_entries.school_id and a.id=grade_entries.assessment_id
      and private.can_manage_class(a.school_id,a.class_id)
  )
);
create policy grade_entries_staff_manage on public.grade_entries
for all to authenticated using (
  private.has_school_role(school_id,array['school_admin'])
  or exists (
    select 1 from public.assessments a
    where a.school_id=grade_entries.school_id and a.id=grade_entries.assessment_id
      and private.can_manage_class(a.school_id,a.class_id)
  )
)
with check (
  private.has_school_role(school_id,array['school_admin'])
  or exists (
    select 1 from public.assessments a
    where a.school_id=grade_entries.school_id and a.id=grade_entries.assessment_id
      and private.can_manage_class(a.school_id,a.class_id)
  )
);

create policy development_records_staff_read on public.student_development_records
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or private.can_manage_class(school_id,class_id)
  or (
    status='published' and family_visible
    and (private.is_student_self(school_id,student_id) or private.is_guardian_linked(school_id,student_id))
  )
);
create policy development_records_staff_manage on public.student_development_records
for all to authenticated using (private.can_manage_class(school_id,class_id))
with check (private.can_manage_class(school_id,class_id));

create policy student_report_cards_authorized_read on public.student_report_cards
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or private.can_manage_class(school_id,class_id)
  or (
    status='published'
    and (private.is_student_self(school_id,student_id) or private.is_guardian_linked(school_id,student_id))
  )
);
create policy student_report_cards_admin_manage on public.student_report_cards
for all to authenticated using (
  private.has_school_role(school_id,array['school_admin'])
  or (
    private.has_school_role(school_id,array['coordinator'])
    and private.is_staff_assigned_to_class(school_id,class_id)
  )
)
with check (
  private.has_school_role(school_id,array['school_admin'])
  or (
    private.has_school_role(school_id,array['coordinator'])
    and private.is_staff_assigned_to_class(school_id,class_id)
  )
);

create policy report_card_subject_results_authorized_read on public.report_card_subject_results
for select to authenticated using (
  exists (
    select 1 from public.student_report_cards r
    where r.school_id=report_card_subject_results.school_id
      and r.id=report_card_subject_results.report_card_id
      and (
        private.has_school_role(r.school_id,array['school_admin','secretary'])
        or private.can_manage_class(r.school_id,r.class_id)
        or (r.status='published' and (
          private.is_student_self(r.school_id,r.student_id)
          or private.is_guardian_linked(r.school_id,r.student_id)
        ))
      )
  )
);
create policy report_card_subject_results_admin_manage on public.report_card_subject_results
for all to authenticated using (
  exists (
    select 1 from public.student_report_cards r
    where r.school_id=report_card_subject_results.school_id
      and r.id=report_card_subject_results.report_card_id
      and (
        private.has_school_role(r.school_id,array['school_admin'])
        or (
          private.has_school_role(r.school_id,array['coordinator'])
          and private.is_staff_assigned_to_class(r.school_id,r.class_id)
        )
      )
  )
)
with check (
  exists (
    select 1 from public.student_report_cards r
    where r.school_id=report_card_subject_results.school_id
      and r.id=report_card_subject_results.report_card_id
      and (
        private.has_school_role(r.school_id,array['school_admin'])
        or (
          private.has_school_role(r.school_id,array['coordinator'])
          and private.is_staff_assigned_to_class(r.school_id,r.class_id)
        )
      )
  )
);
