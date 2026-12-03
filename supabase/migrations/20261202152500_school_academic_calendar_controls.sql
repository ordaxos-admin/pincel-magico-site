-- Academic calendar is configured explicitly by Direction.
-- Planned academic years cannot be opened until at least one valid,
-- non-overlapping academic term has been registered.

create or replace function private.create_school_academic_term(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_label text,
  p_term_type text,
  p_starts_on date,
  p_ends_on date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year public.academic_years%rowtype;
  v_sequence integer;
  v_term_id uuid;
begin
  if (select auth.uid()) is null
     or not private.has_school_role(p_school_id,array['school_admin']) then
    raise exception 'Only an active school administrator may configure the academic calendar'
      using errcode='42501';
  end if;

  if length(trim(coalesce(p_label,''))) not between 2 and 80 then
    raise exception 'Academic term label must contain between 2 and 80 characters'
      using errcode='22023';
  end if;

  if p_term_type not in ('bimester','trimester','semester','annual','custom') then
    raise exception 'Academic term type is invalid'
      using errcode='22023';
  end if;

  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on then
    raise exception 'Academic term dates are invalid'
      using errcode='22023';
  end if;

  select * into v_year
  from public.academic_years
  where school_id=p_school_id and id=p_academic_year_id
  for update;

  if not found or v_year.status <> 'planned' then
    raise exception 'Academic terms can only be configured for a planned academic year'
      using errcode='23514';
  end if;

  if p_starts_on < v_year.starts_on or p_ends_on > v_year.ends_on then
    raise exception 'Academic term must fit inside the academic year'
      using errcode='23514';
  end if;

  if p_term_type='annual' and exists (
    select 1 from public.academic_terms t
    where t.school_id=p_school_id and t.academic_year_id=p_academic_year_id
  ) then
    raise exception 'An annual term must be the only term in the academic year'
      using errcode='23514';
  end if;

  if p_term_type<>'annual' and exists (
    select 1 from public.academic_terms t
    where t.school_id=p_school_id and t.academic_year_id=p_academic_year_id
      and t.term_type='annual'
  ) then
    raise exception 'An academic year with an annual term cannot receive additional terms'
      using errcode='23514';
  end if;
  if exists (
    select 1
    from public.academic_terms t
    where t.school_id=p_school_id
      and t.academic_year_id=p_academic_year_id
      and t.starts_on <= p_ends_on
      and p_starts_on <= t.ends_on
  ) then
    raise exception 'Academic term dates cannot overlap another term'
      using errcode='23514';
  end if;


  select coalesce(max(sequence_order),0)+1
  into v_sequence
  from public.academic_terms
  where school_id=p_school_id and academic_year_id=p_academic_year_id;

  insert into public.academic_terms(
    school_id,academic_year_id,label,term_type,sequence_order,
    starts_on,ends_on,status
  )
  values(
    p_school_id,p_academic_year_id,trim(p_label),p_term_type,v_sequence,
    p_starts_on,p_ends_on,'planned'
  )
  returning id into v_term_id;

  return v_term_id;
end;
$$;

revoke all on function private.create_school_academic_term(uuid,uuid,text,text,date,date)
  from public,anon,authenticated;
grant execute on function private.create_school_academic_term(uuid,uuid,text,text,date,date)
  to authenticated;

create or replace function public.create_school_academic_term(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_label text,
  p_term_type text,
  p_starts_on date,
  p_ends_on date
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.create_school_academic_term(
    p_school_id,p_academic_year_id,p_label,p_term_type,p_starts_on,p_ends_on
  );
$$;

revoke all on function public.create_school_academic_term(uuid,uuid,text,text,date,date)
  from public,anon;
grant execute on function public.create_school_academic_term(uuid,uuid,text,text,date,date)
  to authenticated;

create or replace function private.open_school_academic_year(
  p_school_id uuid,
  p_academic_year_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year public.academic_years%rowtype;
  v_term_count integer;
  v_annual_count integer;
  v_opened_id uuid;
begin
  if (select auth.uid()) is null
     or not private.has_school_role(p_school_id,array['school_admin']) then
    raise exception 'Only an active school administrator may open an academic year'
      using errcode='42501';
  end if;

  select * into v_year
  from public.academic_years
  where school_id=p_school_id and id=p_academic_year_id
  for update;

  if not found or v_year.status <> 'planned' then
    raise exception 'Only a planned academic year can be opened'
      using errcode='23514';
  end if;

  select count(*)::integer,
         count(*) filter (where term_type='annual')::integer
  into v_term_count,v_annual_count
  from public.academic_terms
  where school_id=p_school_id and academic_year_id=p_academic_year_id;

  if v_term_count=0 then
    raise exception 'At least one academic term must be configured before opening the academic year'
      using errcode='23514';
  end if;

  if v_annual_count>0 and v_term_count<>1 then
    raise exception 'An annual term must be the only term in the academic year'
      using errcode='23514';
  end if;

  if exists (
    select 1
    from public.academic_terms t
    where t.school_id=p_school_id
      and t.academic_year_id=p_academic_year_id
      and (
        t.starts_on < v_year.starts_on
        or t.ends_on > v_year.ends_on
        or t.status <> 'planned'
      )
  ) then
    raise exception 'Academic terms must be planned and fit inside the academic year'
      using errcode='23514';
  end if;

  if exists (
    select 1
    from public.academic_terms a
    join public.academic_terms b
      on b.school_id=a.school_id
     and b.academic_year_id=a.academic_year_id
     and b.sequence_order>a.sequence_order
    where a.school_id=p_school_id
      and a.academic_year_id=p_academic_year_id
      and a.starts_on <= b.ends_on
      and b.starts_on <= a.ends_on
  ) then
    raise exception 'Academic terms cannot overlap when opening the academic year'
      using errcode='23514';
  end if;

  update public.academic_terms
  set status='open',updated_at=now()
  where school_id=p_school_id
    and academic_year_id=p_academic_year_id
    and status='planned';

  update public.academic_years
  set status='open',updated_at=now()
  where school_id=p_school_id and id=p_academic_year_id
  returning id into v_opened_id;

  return v_opened_id;
end;
$$;

revoke all on function private.open_school_academic_year(uuid,uuid)
  from public,anon,authenticated;
grant execute on function private.open_school_academic_year(uuid,uuid)
  to authenticated;

create or replace function public.open_school_academic_year(
  p_school_id uuid,
  p_academic_year_id uuid
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.open_school_academic_year(p_school_id,p_academic_year_id);
$$;

revoke all on function public.open_school_academic_year(uuid,uuid)
  from public,anon;
grant execute on function public.open_school_academic_year(uuid,uuid)
  to authenticated;

comment on function public.create_school_academic_term(uuid,uuid,text,text,date,date) is
  'Creates an explicitly configured, non-overlapping term in a planned academic year. Direction only.';
comment on function public.open_school_academic_year(uuid,uuid) is
  'Opens a planned academic year only after one or more valid, non-overlapping periods are configured. Direction only.';
