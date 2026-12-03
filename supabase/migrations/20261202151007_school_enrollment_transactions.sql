-- Transactional enrollment confirmation.
-- Requires a school-admin-approved enrollment.required_document_types setting.
-- All side effects commit or roll back together: student, guardians, roster, documents and enrollment.

create unique index student_guardians_one_primary_idx
on public.student_guardians(school_id,student_id)
where is_primary and status='active';

create or replace function private.confirm_school_enrollment(
  p_school_id uuid,
  p_enrollment_id uuid,
  p_class_id uuid default null,
  p_starts_on date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enrollment public.enrollments%rowtype;
  v_class public.school_classes%rowtype;
  v_year public.academic_years%rowtype;
  v_student public.students%rowtype;
  v_student_id uuid;
  v_class_id uuid;
  v_starts_on date;
  v_required jsonb;
  v_required_types text[];
  v_missing_types text[];
  v_legal_guardians integer;
  v_primary_guardians integer;
  v_enrolled_count integer;
begin
  if (select auth.uid()) is null
    or not private.has_school_role(p_school_id,array['school_admin','secretary']) then
    raise exception 'Only an active school administrator or secretary may confirm enrollment'
      using errcode='42501';
  end if;

  select * into v_enrollment
  from public.enrollments
  where school_id=p_school_id and id=p_enrollment_id
  for update;

  if not found then
    raise exception 'Enrollment not found in this school' using errcode='P0002';
  end if;

  -- Idempotent retry: never create a second student or class placement.
  if v_enrollment.status='confirmed' and v_enrollment.student_id is not null then
    if not exists (
      select 1 from public.student_class_enrollments e
      where e.school_id=p_school_id
        and e.enrollment_id=p_enrollment_id
        and e.student_id=v_enrollment.student_id
    ) then
      raise exception 'Confirmed enrollment is missing its class placement; manual reconciliation required'
        using errcode='55000';
    end if;
    return v_enrollment.student_id;
  end if;

  if v_enrollment.status not in ('documents_review','approved') then
    raise exception 'Enrollment must be approved and in document review before confirmation'
      using errcode='22023';
  end if;

  v_class_id := coalesce(p_class_id,v_enrollment.requested_class_id);
  if v_class_id is null then
    raise exception 'A destination class is required before confirmation' using errcode='22023';
  end if;

  select * into v_class
  from public.school_classes
  where school_id=p_school_id
    and id=v_class_id
    and status='active'
  for update;

  if not found then
    raise exception 'Destination class is not active in this school' using errcode='23503';
  end if;

  if v_class.academic_year_id <> v_enrollment.academic_year_id
    or v_class.education_stage_id <> v_enrollment.education_stage_id then
    raise exception 'Destination class does not match the enrollment academic year and education stage'
      using errcode='23514';
  end if;

  select * into v_year
  from public.academic_years
  where school_id=p_school_id and id=v_class.academic_year_id;

  if not found or v_year.status not in ('planned','open') then
    raise exception 'Academic year is not open for enrollment' using errcode='22023';
  end if;

  v_starts_on := coalesce(p_starts_on,v_year.starts_on);
  if v_starts_on < v_year.starts_on or v_starts_on > v_year.ends_on then
    raise exception 'Enrollment start date must fall within the academic year'
      using errcode='22023';
  end if;

  -- The document list is an explicit school policy, not a hard-coded assumption.
  select setting_value into v_required
  from public.school_settings
  where school_id=p_school_id
    and setting_key='enrollment.required_document_types'
  for share;

  if not found or jsonb_typeof(v_required) <> 'array' then
    raise exception 'Enrollment document policy is not configured by school management'
      using errcode='55000';
  end if;

  if exists (
    select 1
    from jsonb_array_elements_text(v_required) as required_type(value)
    where value not in (
      'birth_certificate','identity_document','proof_of_address',
      'health_record','enrollment_form','student_photo','transfer_record','other'
    )
  ) then
    raise exception 'Enrollment document policy contains an unsupported document type'
      using errcode='22023';
  end if;

  select coalesce(array_agg(distinct required_type.value),array[]::text[])
  into v_required_types
  from jsonb_array_elements_text(v_required) as required_type(value);

  select coalesce(array_agg(required_type),array[]::text[])
  into v_missing_types
  from unnest(v_required_types) as required_type
  where not exists (
    select 1
    from public.student_documents d
    where d.school_id=p_school_id
      and d.enrollment_id=p_enrollment_id
      and d.document_type=required_type
      and d.status='verified'
  );

  if cardinality(v_missing_types) > 0 then
    raise exception 'Required enrollment documents are not verified: %',
      array_to_string(v_missing_types,', ')
      using errcode='23514';
  end if;

  select count(*) filter (where ec.is_legal_responsible),
         count(*) filter (where ec.is_primary)
  into v_legal_guardians,v_primary_guardians
  from public.enrollment_contacts ec
  join public.school_contacts c
    on c.school_id=ec.school_id and c.id=ec.contact_id
  where ec.school_id=p_school_id
    and ec.enrollment_id=p_enrollment_id
    and c.contact_status='active';

  if v_legal_guardians < 1 then
    raise exception 'At least one active legal guardian is required before confirming a student enrollment'
      using errcode='23514';
  end if;
  if v_primary_guardians > 1 then
    raise exception 'Only one primary guardian may be selected for an enrollment'
      using errcode='23514';
  end if;

  -- Existing students may be reenrolled. Verify identity before attaching a new class.
  if v_enrollment.student_id is not null then
    select * into v_student
    from public.students
    where school_id=p_school_id and id=v_enrollment.student_id
    for update;

    if not found then
      raise exception 'Linked student was not found in this school' using errcode='P0002';
    end if;
    if v_student.record_status in ('graduated','cancelled') then
      raise exception 'A graduated or cancelled student cannot be silently reactivated'
        using errcode='22023';
    end if;
    if lower(trim(v_student.full_name)) <> lower(trim(v_enrollment.applicant_full_name)) then
      raise exception 'Applicant name does not match the linked student record'
        using errcode='23514';
    end if;
    if v_student.birth_date is not null
      and v_enrollment.applicant_birth_date is not null
      and v_student.birth_date <> v_enrollment.applicant_birth_date then
      raise exception 'Applicant birth date does not match the linked student record'
        using errcode='23514';
    end if;

    update public.students
    set education_stage_id=v_enrollment.education_stage_id,
        birth_date=coalesce(birth_date,v_enrollment.applicant_birth_date),
        record_status='active'
    where school_id=p_school_id and id=v_student.id;

    v_student_id := v_student.id;
  else
    insert into public.students(
      school_id,full_name,birth_date,education_stage_id,record_status,enrolled_at
    )
    values(
      p_school_id,
      trim(v_enrollment.applicant_full_name),
      v_enrollment.applicant_birth_date,
      v_enrollment.education_stage_id,
      'active',
      v_starts_on
    )
    returning id into v_student_id;
  end if;

  -- Locking the class row above serializes concurrent confirmations against its capacity.
  select count(*) into v_enrolled_count
  from public.student_class_enrollments e
  where e.school_id=p_school_id
    and e.class_id=v_class_id
    and e.status='active'
    and e.starts_on <= v_year.ends_on
    and coalesce(e.ends_on,v_year.ends_on) >= v_year.starts_on
    and e.student_id <> v_student_id;

  if v_class.capacity is not null and v_enrolled_count >= v_class.capacity then
    raise exception 'Destination class has reached its capacity (%)',v_class.capacity
      using errcode='23514';
  end if;

  -- End the previous active placement before creating the new period placement.
  if exists (
    select 1 from public.student_class_enrollments e
    where e.school_id=p_school_id and e.student_id=v_student_id
      and e.status='active' and e.ends_on is null
      and e.starts_on >= v_starts_on
  ) then
    raise exception 'New class placement must start after the current placement'
      using errcode='23514';
  end if;

  update public.student_class_enrollments
  set ends_on=v_starts_on - 1,
      status=case when class_id=v_class_id then 'completed' else 'transferred' end
  where school_id=p_school_id
    and student_id=v_student_id
    and status='active'
    and ends_on is null;

  insert into public.student_class_enrollments(
    school_id,student_id,class_id,enrollment_id,starts_on,status
  )
  values(
    p_school_id,v_student_id,v_class_id,p_enrollment_id,v_starts_on,'active'
  );

  -- Preserve the one-primary-guardian invariant when a family relationship changes.
  if v_primary_guardians=1 then
    update public.student_guardians sg
    set is_primary=false,updated_at=now()
    where sg.school_id=p_school_id
      and sg.student_id=v_student_id
      and sg.status='active'
      and sg.is_primary
      and not exists (
        select 1 from public.enrollment_contacts ec
        where ec.school_id=p_school_id
          and ec.enrollment_id=p_enrollment_id
          and ec.contact_id=sg.contact_id
          and ec.is_primary
      );
  end if;

  insert into public.student_guardians(
    school_id,student_id,contact_id,relationship,
    is_legal_responsible,is_financial_responsible,
    can_view_academic,can_view_finance,is_primary,status
  )
  select
    p_school_id,v_student_id,ec.contact_id,ec.relationship,
    ec.is_legal_responsible,ec.is_financial_responsible,
    true,ec.is_financial_responsible,ec.is_primary,'active'
  from public.enrollment_contacts ec
  join public.school_contacts c
    on c.school_id=ec.school_id and c.id=ec.contact_id
  where ec.school_id=p_school_id
    and ec.enrollment_id=p_enrollment_id
    and c.contact_status='active'
  on conflict (school_id,student_id,contact_id)
  do update set
    relationship=excluded.relationship,
    is_legal_responsible=excluded.is_legal_responsible,
    is_financial_responsible=excluded.is_financial_responsible,
    can_view_finance=excluded.can_view_finance,
    is_primary=excluded.is_primary,
    status='active',
    updated_at=now();

  -- Only verified documents become part of the permanent student record.
  update public.student_documents
  set student_id=v_student_id,
      enrollment_id=null,
      updated_at=now()
  where school_id=p_school_id
    and enrollment_id=p_enrollment_id
    and status='verified';

  update public.enrollments
  set student_id=v_student_id,
      requested_class_id=v_class_id,
      status='confirmed',
      reviewed_by=(select auth.uid()),
      reviewed_at=now(),
      confirmed_at=now()
  where school_id=p_school_id and id=p_enrollment_id;

  return v_student_id;
end;
$$;

revoke all on function private.confirm_school_enrollment(uuid,uuid,uuid,date)
from public,anon,authenticated;
grant execute on function private.confirm_school_enrollment(uuid,uuid,uuid,date)
to authenticated;

create or replace function public.confirm_school_enrollment(
  p_school_id uuid,
  p_enrollment_id uuid,
  p_class_id uuid default null,
  p_starts_on date default null
)
returns uuid
language sql
security invoker
set search_path=''
as $$
  select private.confirm_school_enrollment(
    p_school_id,p_enrollment_id,p_class_id,p_starts_on
  );
$$;

revoke all on function public.confirm_school_enrollment(uuid,uuid,uuid,date)
from public,anon;
grant execute on function public.confirm_school_enrollment(uuid,uuid,uuid,date)
to authenticated;

comment on function public.confirm_school_enrollment(uuid,uuid,uuid,date) is
  'Atomically confirms an approved enrollment after school-configured document verification, validates class capacity, creates/links a student and guardians, transfers verified documents and records dated class history. Safe to retry.';
