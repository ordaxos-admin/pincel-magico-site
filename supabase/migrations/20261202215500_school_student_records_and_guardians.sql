-- Canonical student identity, guardian relationship and departure lifecycle.
-- All writes are actor-attributed transactions; browser roles receive read-only table access.

alter table public.students
  add column profile_updated_by uuid references auth.users(id) on delete restrict,
  add column departure_reason text,
  add column departure_notes text,
  add column departure_recorded_by uuid references auth.users(id) on delete restrict,
  add constraint students_departure_reason_check
    check (departure_reason is null or departure_reason in (
      'external_transfer','withdrawal','graduation','cancellation',
      'administrative_inactivation','other'
    )),
  add constraint students_departure_notes_check
    check (departure_notes is null or length(departure_notes) <= 500);

alter table public.school_contacts
  add column created_by uuid references auth.users(id) on delete restrict,
  add column updated_by uuid references auth.users(id) on delete restrict;

alter table public.student_guardians
  add column created_by uuid references auth.users(id) on delete restrict,
  add column updated_by uuid references auth.users(id) on delete restrict;

alter table public.student_class_enrollments
  drop constraint student_class_end_reason_check,
  add constraint student_class_end_reason_check
    check (end_reason is null or end_reason in (
      'reclassification','promotion','capacity_change',
      'administrative_correction','other','school_exit',
      'external_transfer','withdrawal','graduation','cancellation'
    ));

-- The enrollment confirmation SECURITY DEFINER function remains the only initial
-- student creation path. Profile and departure updates use their own RPCs.
drop policy if exists students_secretary_insert on public.students;
drop policy if exists students_secretary_update on public.students;

drop policy if exists school_contacts_secretary_manage on public.school_contacts;
create policy school_contacts_management_read on public.school_contacts
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or portal_user_id=(select auth.uid())
);

drop policy if exists student_guardians_secretary_manage on public.student_guardians;
create policy student_guardians_management_read on public.student_guardians
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or exists (
    select 1 from public.school_contacts c
    where c.school_id=student_guardians.school_id
      and c.id=student_guardians.contact_id
      and c.portal_user_id=(select auth.uid())
  )
);

create or replace function private.update_school_student_profile(
  p_school_id uuid,
  p_student_id uuid,
  p_full_name text,
  p_preferred_name text,
  p_birth_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_student public.students%rowtype;
  v_full_name text := nullif(btrim(p_full_name),'');
  v_preferred_name text := nullif(btrim(p_preferred_name),'');
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','secretary']) then
    raise exception 'Only an active school administrator or secretary may update student records'
      using errcode='42501';
  end if;

  if v_full_name is null or length(v_full_name) not between 2 and 160 then
    raise exception 'Student full name must contain between 2 and 160 characters'
      using errcode='22023';
  end if;
  if v_preferred_name is not null and length(v_preferred_name)>160 then
    raise exception 'Preferred name cannot exceed 160 characters'
      using errcode='22023';
  end if;
  if p_birth_date is not null and p_birth_date>current_date then
    raise exception 'Student birth date cannot be in the future'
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

  update public.students
  set full_name=v_full_name,
      preferred_name=v_preferred_name,
      birth_date=p_birth_date,
      profile_updated_by=v_actor
  where school_id=p_school_id and id=p_student_id;
end;
$$;

revoke all on function private.update_school_student_profile(uuid,uuid,text,text,date)
  from public,anon,authenticated;
grant execute on function private.update_school_student_profile(uuid,uuid,text,text,date)
  to authenticated;

create or replace function public.update_school_student_profile(
  p_school_id uuid,
  p_student_id uuid,
  p_full_name text,
  p_preferred_name text,
  p_birth_date date
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.update_school_student_profile(
    p_school_id,p_student_id,p_full_name,p_preferred_name,p_birth_date
  );
$$;

revoke all on function public.update_school_student_profile(uuid,uuid,text,text,date)
  from public,anon;
grant execute on function public.update_school_student_profile(uuid,uuid,text,text,date)
  to authenticated;

create or replace function private.upsert_school_student_guardian(
  p_school_id uuid,
  p_student_id uuid,
  p_contact_id uuid,
  p_full_name text,
  p_email text,
  p_phone text,
  p_relationship text,
  p_is_legal_responsible boolean,
  p_is_financial_responsible boolean,
  p_authorized_pickup boolean,
  p_can_view_academic boolean,
  p_can_view_finance boolean,
  p_is_primary boolean,
  p_status text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_student public.students%rowtype;
  v_contact public.school_contacts%rowtype;
  v_contact_id uuid := p_contact_id;
  v_guardian_id uuid;
  v_full_name text := nullif(btrim(p_full_name),'');
  v_email text := nullif(lower(btrim(p_email)),'');
  v_phone text := nullif(btrim(p_phone),'');
  v_relationship text := nullif(btrim(p_relationship),'');
  v_status text := coalesce(p_status,'active');
begin
  if v_actor is null
     or not private.has_school_role(p_school_id,array['school_admin','secretary']) then
    raise exception 'Only an active school administrator or secretary may manage student guardians'
      using errcode='42501';
  end if;

  select * into v_student
  from public.students
  where school_id=p_school_id and id=p_student_id
  for update;

  if not found then
    raise exception 'Student not found in this school'
      using errcode='P0002';
  end if;

  if v_status not in ('active','inactive') then
    raise exception 'Guardian relationship status must be active or inactive'
      using errcode='22023';
  end if;
  if v_relationship is null or length(v_relationship) not between 2 and 60 then
    raise exception 'Guardian relationship must contain between 2 and 60 characters'
      using errcode='22023';
  end if;
  if v_email is not null and (position('@' in v_email)<=1 or length(v_email)>254) then
    raise exception 'Guardian email address is invalid'
      using errcode='22023';
  end if;
  if v_phone is not null and length(v_phone)>30 then
    raise exception 'Guardian phone cannot exceed 30 characters'
      using errcode='22023';
  end if;
  if coalesce(p_is_primary,false) and (
    v_status<>'active' or not coalesce(p_is_legal_responsible,false)
  ) then
    raise exception 'The primary guardian must be active and legally responsible'
      using errcode='22023';
  end if;

  if v_contact_id is null then
    if v_full_name is null or length(v_full_name) not between 2 and 160 then
      raise exception 'A new guardian contact requires a full name between 2 and 160 characters'
        using errcode='22023';
    end if;
    insert into public.school_contacts(
      school_id,full_name,email,phone,contact_status,created_by,updated_by
    )
    values(
      p_school_id,v_full_name,v_email,v_phone,'active',v_actor,v_actor
    )
    returning id into v_contact_id;
  else
    select * into v_contact
    from public.school_contacts
    where school_id=p_school_id and id=v_contact_id
    for update;

    if not found then
      raise exception 'Guardian contact not found in this school'
        using errcode='P0002';
    end if;
    if v_contact.contact_status<>'active' and v_status='active' then
      raise exception 'An inactive contact cannot be linked as an active guardian'
        using errcode='23514';
    end if;
    if v_full_name is not null and length(v_full_name) not between 2 and 160 then
      raise exception 'Guardian full name must contain between 2 and 160 characters'
        using errcode='22023';
    end if;

    update public.school_contacts
    set full_name=coalesce(v_full_name,full_name),
        email=v_email,
        phone=v_phone,
        updated_by=v_actor
    where school_id=p_school_id and id=v_contact_id;
  end if;

  if coalesce(p_is_primary,false) then
    update public.student_guardians
    set is_primary=false,updated_by=v_actor
    where school_id=p_school_id
      and student_id=p_student_id
      and status='active'
      and is_primary
      and contact_id<>v_contact_id;
  end if;

  insert into public.student_guardians(
    school_id,student_id,contact_id,relationship,
    is_legal_responsible,is_financial_responsible,authorized_pickup,
    can_view_academic,can_view_finance,is_primary,status,created_by,updated_by
  )
  values(
    p_school_id,p_student_id,v_contact_id,v_relationship,
    coalesce(p_is_legal_responsible,false),
    coalesce(p_is_financial_responsible,false),
    coalesce(p_authorized_pickup,false),
    coalesce(p_can_view_academic,true),
    coalesce(p_can_view_finance,false),
    coalesce(p_is_primary,false),v_status,v_actor,v_actor
  )
  on conflict(school_id,student_id,contact_id)
  do update set
    relationship=excluded.relationship,
    is_legal_responsible=excluded.is_legal_responsible,
    is_financial_responsible=excluded.is_financial_responsible,
    authorized_pickup=excluded.authorized_pickup,
    can_view_academic=excluded.can_view_academic,
    can_view_finance=excluded.can_view_finance,
    is_primary=excluded.is_primary,
    status=excluded.status,
    updated_by=v_actor
  returning id into v_guardian_id;

  if v_student.record_status='active' and not exists (
    select 1 from public.student_guardians
    where school_id=p_school_id and student_id=p_student_id
      and status='active' and is_legal_responsible
  ) then
    raise exception 'An active student must retain at least one active legal guardian'
      using errcode='23514';
  end if;

  if v_student.record_status='active' and not exists (
    select 1 from public.student_guardians
    where school_id=p_school_id and student_id=p_student_id
      and status='active' and is_primary
  ) then
    raise exception 'An active student must retain one active primary guardian'
      using errcode='23514';
  end if;

  return v_guardian_id;
end;
$$;

revoke all on function private.upsert_school_student_guardian(
  uuid,uuid,uuid,text,text,text,text,boolean,boolean,boolean,boolean,boolean,boolean,text
) from public,anon,authenticated;
grant execute on function private.upsert_school_student_guardian(
  uuid,uuid,uuid,text,text,text,text,boolean,boolean,boolean,boolean,boolean,boolean,text
) to authenticated;

create or replace function public.upsert_school_student_guardian(
  p_school_id uuid,
  p_student_id uuid,
  p_contact_id uuid,
  p_full_name text,
  p_email text,
  p_phone text,
  p_relationship text,
  p_is_legal_responsible boolean,
  p_is_financial_responsible boolean,
  p_authorized_pickup boolean,
  p_can_view_academic boolean,
  p_can_view_finance boolean,
  p_is_primary boolean,
  p_status text
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.upsert_school_student_guardian(
    p_school_id,p_student_id,p_contact_id,p_full_name,p_email,p_phone,p_relationship,
    p_is_legal_responsible,p_is_financial_responsible,p_authorized_pickup,
    p_can_view_academic,p_can_view_finance,p_is_primary,p_status
  );
$$;

revoke all on function public.upsert_school_student_guardian(
  uuid,uuid,uuid,text,text,text,text,boolean,boolean,boolean,boolean,boolean,boolean,text
) from public,anon;
grant execute on function public.upsert_school_student_guardian(
  uuid,uuid,uuid,text,text,text,text,boolean,boolean,boolean,boolean,boolean,boolean,text
) to authenticated;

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

revoke all on function private.close_school_student_record(uuid,uuid,text,date,text,text)
  from public,anon,authenticated;
grant execute on function private.close_school_student_record(uuid,uuid,text,date,text,text)
  to authenticated;

create or replace function public.close_school_student_record(
  p_school_id uuid,
  p_student_id uuid,
  p_record_status text,
  p_effective_on date,
  p_reason text,
  p_notes text default null
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.close_school_student_record(
    p_school_id,p_student_id,p_record_status,p_effective_on,p_reason,p_notes
  );
$$;

revoke all on function public.close_school_student_record(uuid,uuid,text,date,text,text)
  from public,anon;
grant execute on function public.close_school_student_record(uuid,uuid,text,date,text,text)
  to authenticated;

comment on function public.update_school_student_profile(uuid,uuid,text,text,date) is
  'Updates canonical student identity fields and records the authenticated school operator.';
comment on function public.upsert_school_student_guardian(uuid,uuid,uuid,text,text,text,text,boolean,boolean,boolean,boolean,boolean,boolean,text) is
  'Creates or updates a contact and its student guardian relationship atomically; preserves active legal and primary guardian invariants.';
comment on function public.close_school_student_record(uuid,uuid,text,date,text,text) is
  'Closes a student record and current dated class placement atomically, retaining identity, documents and the full academic history.';
