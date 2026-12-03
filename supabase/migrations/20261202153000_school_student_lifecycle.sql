-- Canonical student class lifecycle: transfers are atomic and dated.
-- Existing enrollment confirmation remains the only initial-placement path.
-- Direct table writes are removed; lifecycle operations go through this RPC.

alter table public.student_class_enrollments
  add column started_by uuid references auth.users(id) on delete restrict,
  add column ended_by uuid references auth.users(id) on delete restrict,
  add column previous_placement_id uuid,
  add column change_reason text,
  add column end_reason text,
  add constraint student_class_previous_placement_fk
    foreign key (school_id,previous_placement_id)
    references public.student_class_enrollments(school_id,id)
    on delete restrict,
  add constraint student_class_change_reason_check
    check (change_reason is null or change_reason in (
      'initial_enrollment',
      'reclassification',
      'promotion',
      'capacity_change',
      'administrative_correction',
      'other'
    )),
  add constraint student_class_end_reason_check
    check (end_reason is null or end_reason in (
      'reclassification',
      'promotion',
      'capacity_change',
      'administrative_correction',
      'other',
      'school_exit'
    ));

comment on column public.student_class_enrollments.started_by is
  'Authenticated school operator who created the placement when available.';
comment on column public.student_class_enrollments.ended_by is
  'Authenticated school operator who closed this dated placement.';
comment on column public.student_class_enrollments.previous_placement_id is
  'Prior dated placement superseded by this movement; preserves a navigable class-history chain.';
comment on column public.student_class_enrollments.change_reason is
  'Reason selected by the school operator when this placement supersedes another one.';
comment on column public.student_class_enrollments.end_reason is
  'Reason selected by the school operator when ending this dated placement.';

-- Class placements are read by authorized school roles, but can no longer be
-- inserted/updated by a client using a broad table policy.
drop policy if exists student_class_enrollments_admin_manage
  on public.student_class_enrollments;

create policy student_class_enrollments_management_read
on public.student_class_enrollments
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary','coordinator'])
  or private.can_read_student(school_id,student_id)
);

create or replace function private.transfer_school_student_class(
  p_school_id uuid,
  p_student_id uuid,
  p_target_class_id uuid,
  p_effective_on date,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_student public.students%rowtype;
  v_current public.student_class_enrollments%rowtype;
  v_target public.school_classes%rowtype;
  v_year public.academic_years%rowtype;
  v_target_stage public.education_stages%rowtype;
  v_occupied integer;
  v_new_placement uuid;
  v_effective_on date := coalesce(p_effective_on,current_date);
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','secretary']) then
    raise exception 'Only an active school administrator or secretary may transfer a student between classes'
      using errcode='42501';
  end if;

  if p_reason not in (
    'reclassification','promotion','capacity_change','administrative_correction','other'
  ) then
    raise exception 'A valid class movement reason is required'
      using errcode='22023';
  end if;

  select * into v_student
  from public.students
  where school_id=p_school_id and id=p_student_id
  for update;

  if not found then
    raise exception 'Student not found in this school'
      using errcode='P0002';
  end if;

  if v_student.record_status <> 'active' then
    raise exception 'Only an active student can be moved between classes'
      using errcode='22023';
  end if;

  select * into v_current
  from public.student_class_enrollments
  where school_id=p_school_id
    and student_id=p_student_id
    and status='active'
    and ends_on is null
  for update;

  if not found then
    raise exception 'Student has no current active class placement'
      using errcode='55000';
  end if;

  if v_current.class_id=p_target_class_id then
    return v_current.id;
  end if;

  if v_effective_on <= v_current.starts_on then
    raise exception 'Transfer date must be after the current placement start date'
      using errcode='22023';
  end if;

  select * into v_target
  from public.school_classes
  where school_id=p_school_id
    and id=p_target_class_id
    and status='active'
  for update;

  if not found then
    raise exception 'Target class is not active in this school'
      using errcode='23503';
  end if;

  select * into v_year
  from public.academic_years
  where school_id=p_school_id
    and id=v_target.academic_year_id
  for share;

  if not found or v_year.status <> 'open' then
    raise exception 'Target academic year must be open before a student transfer'
      using errcode='23514';
  end if;

  if v_effective_on < v_year.starts_on or v_effective_on > v_year.ends_on then
    raise exception 'Transfer date must fall within the target academic year'
      using errcode='22023';
  end if;

  select * into v_target_stage
  from public.education_stages
  where school_id=p_school_id and id=v_target.education_stage_id
  for share;

  if not found or not v_target_stage.is_active
     or v_target_stage.approved_by is null or v_target_stage.approved_at is null then
    raise exception 'Target education stage must be explicitly approved'
      using errcode='23514';
  end if;

  select count(*)::integer
  into v_occupied
  from public.student_class_enrollments p
  where p.school_id=p_school_id
    and p.class_id=p_target_class_id
    and p.status='active'
    and p.student_id<>p_student_id
    and p.starts_on<=v_effective_on
    and (p.ends_on is null or p.ends_on>=v_effective_on);

  if v_target.capacity is not null and v_occupied>=v_target.capacity then
    raise exception 'Target class has no available capacity on the transfer date'
      using errcode='23514';
  end if;

  update public.student_class_enrollments
  set status='transferred',
      ends_on=v_effective_on-1,
      ended_by=v_actor,
      end_reason=p_reason
  where school_id=p_school_id
    and id=v_current.id
    and status='active'
    and ends_on is null;

  if not found then
    raise exception 'Current class placement changed during transfer; reload the student record'
      using errcode='40001';
  end if;

  insert into public.student_class_enrollments(
    school_id,student_id,class_id,starts_on,status,
    started_by,previous_placement_id,change_reason
  )
  values(
    p_school_id,p_student_id,p_target_class_id,v_effective_on,'active',
    v_actor,v_current.id,p_reason
  )
  returning id into v_new_placement;

  update public.students
  set education_stage_id=v_target.education_stage_id
  where school_id=p_school_id and id=p_student_id;

  return v_new_placement;
end;
$$;

revoke all on function private.transfer_school_student_class(uuid,uuid,uuid,date,text)
  from public,anon,authenticated;
grant execute on function private.transfer_school_student_class(uuid,uuid,uuid,date,text)
  to authenticated;

create or replace function public.transfer_school_student_class(
  p_school_id uuid,
  p_student_id uuid,
  p_target_class_id uuid,
  p_effective_on date,
  p_reason text
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.transfer_school_student_class(
    p_school_id,p_student_id,p_target_class_id,p_effective_on,p_reason
  );
$$;

revoke all on function public.transfer_school_student_class(uuid,uuid,uuid,date,text)
  from public,anon;
grant execute on function public.transfer_school_student_class(uuid,uuid,uuid,date,text)
  to authenticated;

comment on function public.transfer_school_student_class(uuid,uuid,uuid,date,text) is
  'Atomically closes the current dated placement, creates the next placement and updates the student stage. Validates role, year, stage approval, effective date and target capacity.';
