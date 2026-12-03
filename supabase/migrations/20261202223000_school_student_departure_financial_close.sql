-- A student departure also ends recurring billing agreements in the same transaction.
-- Previously issued receivables, confirmed payments, allocations and reversals remain historical records.

-- Prevent recurring billing from being activated for a student whose school record is closed.
-- The row lock serializes activation against the student-departure transaction.
create or replace function private.guard_active_student_billing_plan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student_status text;
begin
  if new.status<>'active' then
    return new;
  end if;

  select s.record_status into v_student_status
  from public.students s
  where s.school_id=new.school_id and s.id=new.student_id
  for key share;

  if not found or v_student_status<>'active' then
    raise exception 'Only an active student may have an active recurring billing plan'
      using errcode='23514';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_active_student_billing_plan() from public,anon,authenticated;
drop trigger if exists billing_plans_require_active_student on public.billing_plans;
create trigger billing_plans_require_active_student
before insert or update on public.billing_plans
for each row execute function private.guard_active_student_billing_plan();
create or replace function private.close_school_student_record(
  p_school_id uuid,
  p_student_id uuid,
  p_record_status text,
  p_effective_on date,
  p_reason text,
  p_notes text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_student public.students%rowtype;
  v_placement public.student_class_enrollments%rowtype;
  v_plan public.billing_plans%rowtype;
  v_plan_end_on date;
  v_placement_status text;
  v_end_reason text;
  v_effective_on date := coalesce(p_effective_on,current_date);
  v_notes text := nullif(btrim(p_notes),'');
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','secretary']) then
    raise exception 'Only an active school administrator or secretary may close student records'
      using errcode='42501';
  end if;

  if p_record_status not in ('inactive','transferred','graduated','cancelled') then
    raise exception 'Student departure status is invalid'
      using errcode='22023';
  end if;
  if not (
    (p_record_status='transferred' and p_reason='external_transfer')
    or (p_record_status='inactive' and p_reason in ('withdrawal','administrative_inactivation','other'))
    or (p_record_status='graduated' and p_reason='graduation')
    or (p_record_status='cancelled' and p_reason='cancellation')
  ) then
    raise exception 'Departure reason does not match the selected student status'
      using errcode='22023';
  end if;
  if v_notes is not null and length(v_notes)>500 then
    raise exception 'Departure notes cannot exceed 500 characters'
      using errcode='22023';
  end if;
  if v_effective_on>current_date then
    raise exception 'Student departure date cannot be in the future'
      using errcode='22023';
  end if;

  -- Match the billing-plan trigger's lock order: plan rows first, student row second.
  -- This prevents deadlocks while the later plan scan picks up any plan activation
  -- that committed before this transaction acquired the student row lock.
  perform bp.id
  from public.billing_plans bp
  where bp.school_id=p_school_id
    and bp.student_id=p_student_id
    and bp.status in ('active','suspended')
  order by bp.id
  for update;

  select * into v_student
  from public.students
  where school_id=p_school_id and id=p_student_id
  for update;

  if not found then
    raise exception 'Student not found in this school'
      using errcode='P0002';
  end if;

  if v_student.record_status<>'active' then
    if v_student.record_status=p_record_status
       and v_student.left_at=v_effective_on
       and v_student.departure_reason=p_reason then
      return true;
    end if;
    raise exception 'Only an active student can be closed; the record is already in a different state'
      using errcode='55000';
  end if;

  if v_student.enrolled_at is not null and v_effective_on<v_student.enrolled_at then
    raise exception 'Departure date cannot precede the enrollment date'
      using errcode='22023';
  end if;

  select * into v_placement
  from public.student_class_enrollments
  where school_id=p_school_id and student_id=p_student_id
    and status='active' and ends_on is null
  for update;

  if found then
    if v_effective_on<v_placement.starts_on then
      raise exception 'Departure date cannot precede the current class placement'
        using errcode='22023';
    end if;
    v_placement_status := case
      when p_record_status='transferred' then 'transferred'
      when p_record_status='graduated' then 'completed'
      else 'cancelled'
    end;
    v_end_reason := case
      when p_reason='external_transfer' then 'external_transfer'
      when p_reason='withdrawal' then 'withdrawal'
      when p_reason='graduation' then 'graduation'
      when p_reason='cancellation' then 'cancellation'
      else 'school_exit'
    end;

    update public.student_class_enrollments
    set status=v_placement_status,
        ends_on=v_effective_on,
        ended_by=v_actor,
        end_reason=v_end_reason
    where school_id=p_school_id and id=v_placement.id
      and status='active' and ends_on is null;

    if not found then
      raise exception 'Current class placement changed while closing the student record'
        using errcode='40001';
    end if;
  end if;

  -- End active and suspended recurring agreements. Draft plans are not contracts,
  -- and already-issued receivables are preserved without voiding balances or payments.
  for v_plan in
    select *
    from public.billing_plans
    where school_id=p_school_id
      and student_id=p_student_id
      and status in ('active','suspended')
    order by id
    for update
  loop
    v_plan_end_on := v_plan.ends_on;
    if v_plan.starts_on<=v_effective_on
       and (v_plan_end_on is null or v_plan_end_on>v_effective_on) then
      v_plan_end_on := v_effective_on;
    end if;

    insert into public.billing_plan_changes(
      school_id,billing_plan_id,changed_by,change_reason,previous_values,new_values
    )
    values(
      p_school_id,
      v_plan.id,
      v_actor,
      'student_departure:'||p_reason,
      jsonb_build_object('status',v_plan.status,'ends_on',v_plan.ends_on),
      jsonb_build_object('status','ended','ends_on',v_plan_end_on)
    );

    update public.billing_plans
    set status='ended',ends_on=v_plan_end_on
    where school_id=p_school_id and id=v_plan.id
      and status in ('active','suspended');

    if not found then
      raise exception 'Billing plan changed while closing the student record'
        using errcode='40001';
    end if;
  end loop;

  update public.students
  set record_status=p_record_status,
      left_at=v_effective_on,
      departure_reason=p_reason,
      departure_notes=v_notes,
      departure_recorded_by=v_actor
  where school_id=p_school_id and id=p_student_id;

  return true;
end;
$$;

comment on function private.close_school_student_record(uuid,uuid,text,date,text,text) is
  'Atomically closes the student, current class placement and active/suspended billing agreements; preserves issued receivables, payment history, documents and academic history.';

comment on function public.close_school_student_record(uuid,uuid,text,date,text,text) is
  'Closes a student, its dated class placement and active/suspended recurring billing plans in one transaction. Existing receivables and payment history remain intact.';