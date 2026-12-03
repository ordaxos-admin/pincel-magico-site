-- Transactional class attendance workflow.
-- Attendance writes go through one tenant-checked transaction with a dated class roster.
create unique index lesson_sessions_school_class_subject_term_date_start_uidx
  on public.lesson_sessions(school_id,class_id,class_subject_id,academic_term_id,session_date,starts_at)
  where status <> 'cancelled';

create table public.attendance_record_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  attendance_record_id uuid not null,
  lesson_session_id uuid not null,
  student_id uuid not null,
  event_type text not null check (event_type in ('marked','corrected')),
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  previous_status text,
  new_status text not null check (new_status in ('present','absent','excused_absence','late')),
  previous_minutes_present integer,
  new_minutes_present integer not null check (new_minutes_present >= 0),
  reason text,
  occurred_at timestamptz not null default now(),
  unique (school_id,id),
  foreign key (school_id,attendance_record_id) references public.attendance_records(school_id,id) on delete restrict,
  foreign key (school_id,lesson_session_id) references public.lesson_sessions(school_id,id) on delete restrict,
  foreign key (school_id,student_id) references public.students(school_id,id) on delete restrict,
  check (
    (event_type='marked' and previous_status is null and previous_minutes_present is null and reason is null)
    or
    (event_type='corrected' and previous_status is not null and previous_minutes_present is not null
      and length(trim(reason)) between 10 and 500)
  )
);
create index attendance_record_events_history_idx
  on public.attendance_record_events(school_id,attendance_record_id,occurred_at desc);
alter table public.attendance_record_events enable row level security;
create policy attendance_record_events_staff_read
  on public.attendance_record_events for select to authenticated
  using (
    private.has_school_role(school_id,array['school_admin'])
    or exists (
      select 1 from public.lesson_sessions s
      where s.school_id=attendance_record_events.school_id
        and s.id=attendance_record_events.lesson_session_id
        and private.can_manage_class(s.school_id,s.class_id)
    )
  );
revoke all on public.attendance_record_events from public,anon,authenticated;
grant select on public.attendance_record_events to authenticated;
create trigger attendance_record_events_append_only
  before update or delete on public.attendance_record_events
  for each row execute function private.prevent_append_only_mutation();

-- Direct row writes would bypass full-roster atomicity and the append-only correction history.
revoke insert,update,delete on public.attendance_records from authenticated;
revoke insert,update,delete on public.lesson_sessions from authenticated;

create or replace function private.save_school_class_attendance(
  p_school_id uuid,p_class_id uuid,p_class_subject_id uuid,p_teacher_staff_id uuid,
  p_academic_term_id uuid,p_session_date date,p_starts_at time,p_ends_at time,p_records jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_class public.school_classes%rowtype;
  v_term public.academic_terms%rowtype;
  v_subject public.class_subjects%rowtype;
  v_teacher public.staff_profiles%rowtype;
  v_session public.lesson_sessions%rowtype;
  v_record jsonb;
  v_student_id uuid;
  v_status text;
  v_minutes integer;
  v_justification text;
  v_correction_reason text;
  v_existing public.attendance_records%rowtype;
  v_attendance_id uuid;
  v_roster_count integer;
  v_input_count integer;
  v_duration integer;
  v_inserted integer := 0;
  v_corrected integer := 0;
  v_unchanged integer := 0;
  v_has_assignment boolean;
  v_is_admin boolean;
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','teacher','coordinator']) then
    raise exception 'Only an authenticated school administrator, assigned teacher or coordinator may record attendance'
      using errcode='42501';
  end if;
  if p_school_id is null or p_class_id is null or p_class_subject_id is null
     or p_teacher_staff_id is null or p_academic_term_id is null or p_session_date is null
     or p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at
     or p_records is null or jsonb_typeof(p_records)<>'array'
     or jsonb_array_length(p_records)<1 or jsonb_array_length(p_records)>200 then
    raise exception 'A valid class session and 1-200 attendance rows are required'
      using errcode='22023';
  end if;
  v_duration := extract(epoch from (p_ends_at-p_starts_at))/60;
  if v_duration<1 or v_duration>480 then
    raise exception 'A lesson session must last between 1 and 480 minutes'
      using errcode='22023';
  end if;

  v_is_admin := private.has_school_role(p_school_id,array['school_admin']);
  if not v_is_admin and not private.has_school_role(p_school_id,array['teacher','coordinator']) then
    raise exception 'The current school membership cannot record attendance'
      using errcode='42501';
  end if;

  select * into v_class from public.school_classes
  where school_id=p_school_id and id=p_class_id for update;
  if not found or v_class.status<>'active' then
    raise exception 'The class is not active in this school' using errcode='P0002';
  end if;

  select * into v_term from public.academic_terms
  where school_id=p_school_id and id=p_academic_term_id
    and academic_year_id=v_class.academic_year_id for update;
  if not found or v_term.status<>'open'
     or p_session_date not between v_term.starts_on and v_term.ends_on then
    raise exception 'The session date must be inside an open academic term for this class'
      using errcode='22023';
  end if;
  if not exists (
    select 1 from public.academic_years y
    where y.school_id=p_school_id and y.id=v_class.academic_year_id
      and y.status='open' and p_session_date between y.starts_on and y.ends_on
  ) then
    raise exception 'The academic year is not open for this session date' using errcode='22023';
  end if;

  select * into v_subject from public.class_subjects
  where school_id=p_school_id and id=p_class_subject_id and class_id=p_class_id
    and status='active' and (starts_on is null or starts_on<=p_session_date)
    and (ends_on is null or ends_on>=p_session_date) for update;
  if not found then
    raise exception 'The subject is not active for this class and date' using errcode='23503';
  end if;

  select * into v_teacher from public.staff_profiles
  where school_id=p_school_id and id=p_teacher_staff_id and employment_status='active' for update;
  if not found then
    raise exception 'The assigned teacher is not active in this school' using errcode='23503';
  end if;

  select exists (
    select 1 from public.staff_class_assignments a
    where a.school_id=p_school_id and a.staff_id=p_teacher_staff_id
      and a.class_id=p_class_id and a.academic_year_id=v_class.academic_year_id
      and a.status='active' and a.assignment_role in ('teacher','coordinator','substitute')
      and a.starts_on<=p_session_date and (a.ends_on is null or a.ends_on>=p_session_date)
  ) into v_has_assignment;
  if not v_has_assignment then
    raise exception 'The teacher has no active assignment to this class on the session date'
      using errcode='42501';
  end if;
  if v_subject.teacher_staff_id is not null and v_subject.teacher_staff_id<>p_teacher_staff_id
     and not exists (
       select 1 from public.staff_class_assignments a
       where a.school_id=p_school_id and a.staff_id=p_teacher_staff_id and a.class_id=p_class_id
         and a.status='active' and a.assignment_role='substitute'
         and a.starts_on<=p_session_date and (a.ends_on is null or a.ends_on>=p_session_date)
     ) then
    raise exception 'Only the assigned teacher or a recorded substitute may own this lesson session'
      using errcode='42501';
  end if;
  if not v_is_admin and not exists (
    select 1 from public.school_memberships m
    where m.school_id=p_school_id and m.id=v_teacher.membership_id
      and m.user_id=v_actor and m.status='active' and m.role in ('teacher','coordinator')
  ) then
    raise exception 'A teacher may only record attendance for their own assigned profile'
      using errcode='42501';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_records) r
    where jsonb_typeof(r)<>'object'
      or coalesce(r->>'student_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      or coalesce(r->>'status','') not in ('present','absent','excused_absence','late')
      or coalesce(r->>'minutes_present','') !~ '^[0-9]{1,3}$'
      or coalesce((r->>'minutes_present')::integer,-1)<0
      or coalesce((r->>'minutes_present')::integer,-1)>v_duration
      or (r ? 'justification' and jsonb_typeof(r->'justification') not in ('string','null'))
      or (r ? 'correction_reason' and jsonb_typeof(r->'correction_reason') not in ('string','null'))
  ) then
    raise exception 'Every attendance row requires a valid student, status and minutes-present value'
      using errcode='22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_records) r
    group by (r->>'student_id') having count(*)>1
  ) then
    raise exception 'A student may appear only once in a class attendance session' using errcode='23505';
  end if;

  select count(*)::integer into v_roster_count
  from public.student_class_enrollments e
  join public.students st on st.school_id=e.school_id and st.id=e.student_id
  where e.school_id=p_school_id and e.class_id=p_class_id
    and e.status<>'cancelled' and e.starts_on<=p_session_date
    and (e.ends_on is null or e.ends_on>=p_session_date)
    and st.record_status<>'cancelled';
  v_input_count := jsonb_array_length(p_records);
  if v_roster_count<1 or v_input_count<>v_roster_count then
    raise exception 'Attendance must contain exactly one row for every student in the dated class roster'
      using errcode='23514';
  end if;
  if exists (
    select 1 from public.student_class_enrollments e
    join public.students st on st.school_id=e.school_id and st.id=e.student_id
    where e.school_id=p_school_id and e.class_id=p_class_id
      and e.status<>'cancelled' and e.starts_on<=p_session_date
      and (e.ends_on is null or e.ends_on>=p_session_date) and st.record_status<>'cancelled'
      and not exists (select 1 from jsonb_array_elements(p_records) r where (r->>'student_id')::uuid=e.student_id)
  ) or exists (
    select 1 from jsonb_array_elements(p_records) r
    where not exists (
      select 1 from public.student_class_enrollments e
      join public.students st on st.school_id=e.school_id and st.id=e.student_id
      where e.school_id=p_school_id and e.class_id=p_class_id
        and e.status<>'cancelled' and e.starts_on<=p_session_date
        and (e.ends_on is null or e.ends_on>=p_session_date)
        and st.record_status<>'cancelled' and e.student_id=(r->>'student_id')::uuid
    )
  ) then
    raise exception 'Attendance contains a student outside the dated class roster' using errcode='23514';
  end if;

  insert into public.lesson_sessions(
    school_id,class_id,class_subject_id,teacher_staff_id,academic_term_id,
    session_date,starts_at,ends_at,status,recorded_by,recorded_at
  ) values (
    p_school_id,p_class_id,p_class_subject_id,p_teacher_staff_id,p_academic_term_id,
    p_session_date,p_starts_at,p_ends_at,'taught',v_actor,now()
  )
  on conflict (school_id,class_id,class_subject_id,academic_term_id,session_date,starts_at)
  where status<>'cancelled'
  do nothing;

  select * into v_session from public.lesson_sessions
  where school_id=p_school_id and class_id=p_class_id and class_subject_id=p_class_subject_id
    and academic_term_id=p_academic_term_id and session_date=p_session_date
    and starts_at=p_starts_at and status<>'cancelled' for update;
  if not found then
    raise exception 'The lesson session could not be created' using errcode='40001';
  end if;
  if v_session.teacher_staff_id<>p_teacher_staff_id or v_session.ends_at<>p_ends_at
     or v_session.status not in ('planned','taught') then
    raise exception 'A different lesson session already occupies this class, subject, date and start time'
      using errcode='23505';
  end if;
  if v_session.status='planned' then
    update public.lesson_sessions set status='taught',recorded_by=v_actor,recorded_at=now()
    where school_id=p_school_id and id=v_session.id;
  end if;

  for v_record in select value from jsonb_array_elements(p_records)
  loop
    v_student_id := (v_record->>'student_id')::uuid;
    v_status := v_record->>'status';
    v_minutes := (v_record->>'minutes_present')::integer;
    v_justification := nullif(btrim(v_record->>'justification'),'');
    v_correction_reason := nullif(btrim(v_record->>'correction_reason'),'');

    select * into v_existing from public.attendance_records
    where school_id=p_school_id and lesson_session_id=v_session.id and student_id=v_student_id
    for update;
    if found then
      if v_existing.status is distinct from v_status
         or v_existing.minutes_present is distinct from v_minutes
         or v_existing.justification is distinct from v_justification then
        if v_correction_reason is null or length(v_correction_reason)<10 or length(v_correction_reason)>500 then
          raise exception 'Changing a saved attendance row requires a correction reason between 10 and 500 characters'
            using errcode='22023';
        end if;
        update public.attendance_records
        set status=v_status,minutes_present=v_minutes,justification=v_justification,
            corrected_by=v_actor,corrected_at=now(),correction_reason=v_correction_reason
        where school_id=p_school_id and id=v_existing.id;
        insert into public.attendance_record_events(
          school_id,attendance_record_id,lesson_session_id,student_id,event_type,actor_user_id,
          previous_status,new_status,previous_minutes_present,new_minutes_present,reason
        ) values (
          p_school_id,v_existing.id,v_session.id,v_student_id,'corrected',v_actor,
          v_existing.status,v_status,v_existing.minutes_present,v_minutes,v_correction_reason
        );
        v_corrected := v_corrected+1;
      else
        v_unchanged := v_unchanged+1;
      end if;
    else
      insert into public.attendance_records(
        school_id,lesson_session_id,class_id,student_id,status,minutes_present,justification,marked_by,marked_at
      ) values (
        p_school_id,v_session.id,p_class_id,v_student_id,v_status,v_minutes,v_justification,v_actor,now()
      ) returning id into v_attendance_id;
      insert into public.attendance_record_events(
        school_id,attendance_record_id,lesson_session_id,student_id,event_type,actor_user_id,new_status,new_minutes_present
      ) values (p_school_id,v_attendance_id,v_session.id,v_student_id,'marked',v_actor,v_status,v_minutes);
      v_inserted := v_inserted+1;
    end if;
  end loop;

  return jsonb_build_object(
    'lesson_session_id',v_session.id,'inserted',v_inserted,
    'corrected',v_corrected,'unchanged',v_unchanged,'roster_count',v_roster_count
  );
end;
$$;

create or replace function public.save_school_class_attendance(
  p_school_id uuid,p_class_id uuid,p_class_subject_id uuid,p_teacher_staff_id uuid,
  p_academic_term_id uuid,p_session_date date,p_starts_at time,p_ends_at time,p_records jsonb
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.save_school_class_attendance(
    p_school_id,p_class_id,p_class_subject_id,p_teacher_staff_id,p_academic_term_id,
    p_session_date,p_starts_at,p_ends_at,p_records
  );
$$;

revoke all on function private.save_school_class_attendance(uuid,uuid,uuid,uuid,uuid,date,time,time,jsonb) from public,anon,authenticated;
grant execute on function private.save_school_class_attendance(uuid,uuid,uuid,uuid,uuid,date,time,time,jsonb) to authenticated;
revoke all on function public.save_school_class_attendance(uuid,uuid,uuid,uuid,uuid,date,time,time,jsonb) from public,anon;
grant execute on function public.save_school_class_attendance(uuid,uuid,uuid,uuid,uuid,date,time,time,jsonb) to authenticated;
comment on function public.save_school_class_attendance(uuid,uuid,uuid,uuid,uuid,date,time,time,jsonb) is
  'Saves one complete dated class roster atomically; enforces open academic period, assigned staff, correction reasons and append-only attendance history.';
