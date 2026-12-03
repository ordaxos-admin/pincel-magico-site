-- Academic governance: pilot stages require explicit direction approval
-- before they can be activated, receive active classes or accept placements.

alter table public.education_stages
  add column approved_by uuid references auth.users(id) on delete restrict,
  add column approved_at timestamptz;

alter table public.education_stages
  alter column is_active set default false;

update public.education_stages
set is_active=false,
    updated_at=now()
where approved_by is null
  and approved_at is null
  and is_active;

alter table public.education_stages
  add constraint education_stages_approval_pair_check
  check ((approved_by is null) = (approved_at is null));

alter table public.education_stages
  add constraint education_stages_activation_requires_approval
  check (not is_active or (approved_by is not null and approved_at is not null));

create or replace function private.require_approved_class_stage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_active boolean;
  v_approved_by uuid;
  v_approved_at timestamptz;
begin
  if new.status <> 'active' then
    return new;
  end if;

  select s.is_active,s.approved_by,s.approved_at
  into v_active,v_approved_by,v_approved_at
  from public.education_stages s
  where s.school_id=new.school_id
    and s.id=new.education_stage_id;

  if not found or not v_active or v_approved_by is null or v_approved_at is null then
    raise exception 'An active class requires an education stage explicitly approved by the school administrator'
      using errcode='23514';
  end if;

  return new;
end;
$$;

revoke all on function private.require_approved_class_stage() from public,anon,authenticated;

create trigger school_classes_require_approved_stage
before insert or update of school_id,education_stage_id,status
on public.school_classes
for each row execute function private.require_approved_class_stage();

create or replace function private.require_approved_placement_stage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_active boolean;
  v_approved_by uuid;
  v_approved_at timestamptz;
begin
  select s.is_active,s.approved_by,s.approved_at
  into v_active,v_approved_by,v_approved_at
  from public.school_classes c
  join public.education_stages s
    on s.school_id=c.school_id and s.id=c.education_stage_id
  where c.school_id=new.school_id
    and c.id=new.class_id
    and c.status='active';

  if not found or not v_active or v_approved_by is null or v_approved_at is null then
    raise exception 'Student placement requires an active class with an approved education stage'
      using errcode='23514';
  end if;

  return new;
end;
$$;

revoke all on function private.require_approved_placement_stage() from public,anon,authenticated;

create trigger student_class_enrollments_require_approved_stage
before insert or update of school_id,class_id,status
on public.student_class_enrollments
for each row execute function private.require_approved_placement_stage();

comment on column public.education_stages.approved_by is
  'School administrator who explicitly approved this education-stage definition for academic operation.';
comment on column public.education_stages.approved_at is
  'Timestamp of the explicit education-stage approval.';
comment on function private.require_approved_class_stage() is
  'Fails closed when creating or activating a class under an unapproved education stage.';
comment on function private.require_approved_placement_stage() is
  'Fails closed when placing a student in a class whose education stage is not approved.';
