-- Read-side RPCs for the live teacher attendance workspace.
create or replace function private.get_school_attendance_class_options(
  p_school_id uuid,
  p_session_date date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_is_admin boolean;
  v_staff_id uuid;
  v_result jsonb;
begin
  if v_actor is null or p_school_id is null or p_session_date is null
     or not private.has_school_role(p_school_id,array['school_admin','teacher','coordinator']) then
    raise exception 'An active school administrator, teacher or coordinator session is required'
      using errcode='42501';
  end if;

  v_is_admin := private.has_school_role(p_school_id,array['school_admin']);
  if not v_is_admin then
    select sp.id into v_staff_id
    from public.staff_profiles sp
    join public.school_memberships m on m.school_id=sp.school_id and m.id=sp.membership_id
    where sp.school_id=p_school_id and m.user_id=v_actor and m.status='active'
      and m.role in ('teacher','coordinator') and sp.employment_status='active';
    if v_staff_id is null then
      raise exception 'The current membership has no active staff profile'
        using errcode='42501';
    end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,
    'name',c.name,
    'section',c.section,
    'shift',c.shift,
    'room',c.room,
    'academicYearId',y.id,
    'academicYearLabel',y.label,
    'educationStageId',s.id,
    'educationStageName',s.name
  ) order by c.name,c.section),'[]'::jsonb)
  into v_result
  from public.school_classes c
  join public.academic_years y on y.school_id=c.school_id and y.id=c.academic_year_id
  join public.education_stages s on s.school_id=c.school_id and s.id=c.education_stage_id
  where c.school_id=p_school_id and c.status='active'
    and y.status='open' and p_session_date between y.starts_on and y.ends_on
    and s.is_active and s.approved_by is not null and s.approved_at is not null
    and exists (
      select 1 from public.academic_terms t
      where t.school_id=c.school_id and t.academic_year_id=y.id
        and t.status='open' and p_session_date between t.starts_on and t.ends_on
    )
    and (
      v_is_admin
      or exists (
        select 1 from public.staff_class_assignments a
        where a.school_id=c.school_id and a.class_id=c.id and a.staff_id=v_staff_id
          and a.academic_year_id=y.id and a.status='active'
          and a.assignment_role in ('teacher','coordinator','substitute')
          and a.starts_on<=p_session_date and (a.ends_on is null or a.ends_on>=p_session_date)
      )
    );
  return v_result;
end;
$$;

create or replace function public.get_school_attendance_class_options(
  p_school_id uuid,p_session_date date
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.get_school_attendance_class_options(p_school_id,p_session_date);
$$;

create or replace function private.get_school_class_attendance_workspace(
  p_school_id uuid,p_class_id uuid,p_session_date date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_class public.school_classes%rowtype;
  v_teacher_staff_id uuid;
  v_is_admin boolean;
  v_membership_role text;
  v_result jsonb;
begin
  if v_actor is null or p_school_id is null or p_class_id is null or p_session_date is null
     or not private.has_school_role(p_school_id,array['school_admin','teacher','coordinator']) then
    raise exception 'An active school administrator, teacher or coordinator session is required'
      using errcode='42501';
  end if;

  if not exists (
    select 1 from jsonb_array_elements(
      private.get_school_attendance_class_options(p_school_id,p_session_date)
    ) as options(value) where options.value->>'id'=p_class_id::text
  ) then
    raise exception 'The class is not assigned or available to this school membership on the requested date'
      using errcode='42501';
  end if;

  v_is_admin := private.has_school_role(p_school_id,array['school_admin']);
  if not v_is_admin then
    select m.role,sp.id into v_membership_role,v_teacher_staff_id
    from public.school_memberships m
    join public.staff_profiles sp on sp.school_id=m.school_id and sp.membership_id=m.id
    where m.school_id=p_school_id and m.user_id=v_actor and m.status='active'
      and m.role in ('teacher','coordinator') and sp.employment_status='active';
  end if;

  select * into v_class from public.school_classes
  where school_id=p_school_id and id=p_class_id and status='active';
  if not found then
    raise exception 'The class is not active in this school' using errcode='P0002';
  end if;

  select jsonb_build_object(
    'class',jsonb_build_object(
      'id',c.id,'name',c.name,'section',c.section,'shift',c.shift,'room',c.room,
      'academicYearId',y.id,'academicYearLabel',y.label,
      'educationStageId',s.id,'educationStageName',s.name
    ),
    'academicTerms',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'id',t.id,'label',t.label,'termType',t.term_type,
        'startsOn',t.starts_on,'endsOn',t.ends_on
      ) order by t.sequence_order),'[]'::jsonb)
      from public.academic_terms t
      where t.school_id=p_school_id and t.academic_year_id=y.id
        and t.status='open' and p_session_date between t.starts_on and t.ends_on
    ),
    'subjects',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'id',cs.id,'subjectId',sub.id,'name',sub.name,
        'teacherStaffId',cs.teacher_staff_id,'weeklyMinutes',cs.weekly_minutes
      ) order by sub.name),'[]'::jsonb)
      from public.class_subjects cs
      join public.subjects sub on sub.school_id=cs.school_id and sub.id=cs.subject_id
      where cs.school_id=p_school_id and cs.class_id=c.id and cs.status='active'
        and (cs.starts_on is null or cs.starts_on<=p_session_date)
        and (cs.ends_on is null or cs.ends_on>=p_session_date)
        and (v_is_admin or cs.teacher_staff_id is null or cs.teacher_staff_id=v_teacher_staff_id
          or exists (
            select 1 from public.staff_class_assignments sa
            where sa.school_id=p_school_id and sa.staff_id=v_teacher_staff_id
              and sa.class_id=c.id and sa.status='active' and sa.assignment_role='substitute'
              and sa.starts_on<=p_session_date and (sa.ends_on is null or sa.ends_on>=p_session_date)
          ))
    ),
    'staff',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'id',sp.id,'jobTitle',sp.job_title,'employeeCode',sp.employee_code,
        'assignmentRole',a.assignment_role
      ) order by sp.job_title),'[]'::jsonb)
      from public.staff_class_assignments a
      join public.staff_profiles sp on sp.school_id=a.school_id and sp.id=a.staff_id
      join public.school_memberships m on m.school_id=sp.school_id and m.id=sp.membership_id
      where a.school_id=p_school_id and a.class_id=c.id
        and a.academic_year_id=y.id and a.status='active'
        and a.assignment_role in ('teacher','coordinator','substitute')
        and a.starts_on<=p_session_date and (a.ends_on is null or a.ends_on>=p_session_date)
        and sp.employment_status='active' and m.status='active'
        and (v_is_admin or sp.id=v_teacher_staff_id)
    ),
    'roster',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'studentId',st.id,'fullName',st.full_name,
        'registrationNumber',st.registration_number,
        'placementStartsOn',e.starts_on,'placementEndsOn',e.ends_on
      ) order by st.full_name),'[]'::jsonb)
      from public.student_class_enrollments e
      join public.students st on st.school_id=e.school_id and st.id=e.student_id
      where e.school_id=p_school_id and e.class_id=c.id and e.status<>'cancelled'
        and e.starts_on<=p_session_date and (e.ends_on is null or e.ends_on>=p_session_date)
        and st.record_status<>'cancelled'
    ),
    'sessions',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'id',ls.id,'classSubjectId',ls.class_subject_id,'teacherStaffId',ls.teacher_staff_id,
        'academicTermId',ls.academic_term_id,'startsAt',ls.starts_at,'endsAt',ls.ends_at,
        'status',ls.status,
        'records',(
          select coalesce(jsonb_agg(jsonb_build_object(
            'studentId',ar.student_id,'status',ar.status,
            'minutesPresent',ar.minutes_present,'justification',ar.justification,
            'correctedAt',ar.corrected_at,'correctionReason',ar.correction_reason
          ) order by ar.student_id),'[]'::jsonb)
          from public.attendance_records ar
          where ar.school_id=ls.school_id and ar.lesson_session_id=ls.id
        )
      ) order by ls.starts_at),'[]'::jsonb)
      from public.lesson_sessions ls
      where ls.school_id=p_school_id and ls.class_id=c.id
        and ls.session_date=p_session_date and ls.status<>'cancelled'
    )
  )
  into v_result
  from public.school_classes c
  join public.academic_years y on y.school_id=c.school_id and y.id=c.academic_year_id
  join public.education_stages s on s.school_id=c.school_id and s.id=c.education_stage_id
  where c.school_id=p_school_id and c.id=p_class_id;
  return v_result;
end;
$$;

create or replace function public.get_school_class_attendance_workspace(
  p_school_id uuid,p_class_id uuid,p_session_date date
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.get_school_class_attendance_workspace(p_school_id,p_class_id,p_session_date);
$$;

revoke all on function private.get_school_attendance_class_options(uuid,date) from public,anon,authenticated;
revoke all on function private.get_school_class_attendance_workspace(uuid,uuid,date) from public,anon,authenticated;
grant execute on function private.get_school_attendance_class_options(uuid,date) to authenticated;
grant execute on function private.get_school_class_attendance_workspace(uuid,uuid,date) to authenticated;
revoke all on function public.get_school_attendance_class_options(uuid,date) from public,anon;
revoke all on function public.get_school_class_attendance_workspace(uuid,uuid,date) from public,anon;
grant execute on function public.get_school_attendance_class_options(uuid,date) to authenticated;
grant execute on function public.get_school_class_attendance_workspace(uuid,uuid,date) to authenticated;

comment on function public.get_school_attendance_class_options(uuid,date) is
  'Lists only open-year classes assigned to the current teacher/coordinator or all visible to school management for the requested date.';
comment on function public.get_school_class_attendance_workspace(uuid,uuid,date) is
  'Returns a bounded, tenant-scoped roster, subjects, eligible staff and existing attendance sessions for one assigned class and date.';
