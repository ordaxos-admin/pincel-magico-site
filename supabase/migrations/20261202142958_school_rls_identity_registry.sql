-- Identity and registry RLS. No authorization is derived from route params or user metadata.
create or replace function private.is_school_member(p_school_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.school_memberships m
    where m.school_id=p_school_id and m.user_id=(select auth.uid()) and m.status='active'
  );
$$;

create or replace function private.has_school_role(p_school_id uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.school_memberships m
    where m.school_id=p_school_id and m.user_id=(select auth.uid())
      and m.status='active' and m.role=any(p_roles)
  );
$$;

create or replace function private.is_staff_assigned_to_class(p_school_id uuid,p_class_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1
    from public.staff_class_assignments a
    join public.staff_profiles sp on sp.school_id=a.school_id and sp.id=a.staff_id
    join public.school_memberships m on m.school_id=sp.school_id and m.id=sp.membership_id
    where a.school_id=p_school_id and a.class_id=p_class_id and a.status='active'
      and a.starts_on<=current_date and (a.ends_on is null or a.ends_on>=current_date)
      and m.user_id=(select auth.uid()) and m.status='active'
      and m.role in ('teacher','coordinator')
  );
$$;

create or replace function private.is_student_self(p_school_id uuid,p_student_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.students s
    where s.school_id=p_school_id and s.id=p_student_id
      and s.portal_user_id=(select auth.uid()) and s.record_status='active'
  );
$$;

create or replace function private.is_guardian_linked(p_school_id uuid,p_student_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.student_guardians sg
    join public.school_contacts c on c.school_id=sg.school_id and c.id=sg.contact_id
    where sg.school_id=p_school_id and sg.student_id=p_student_id and sg.status='active'
      and sg.can_view_academic and c.portal_user_id=(select auth.uid()) and c.contact_status='active'
  );
$$;

create or replace function private.is_guardian_financial(p_school_id uuid,p_student_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.student_guardians sg
    join public.school_contacts c on c.school_id=sg.school_id and c.id=sg.contact_id
    where sg.school_id=p_school_id and sg.student_id=p_student_id and sg.status='active'
      and sg.is_financial_responsible and sg.can_view_finance
      and c.portal_user_id=(select auth.uid()) and c.contact_status='active'
  );
$$;

create or replace function private.can_manage_class(p_school_id uuid,p_class_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.has_school_role(p_school_id,array['school_admin'])
    or private.is_staff_assigned_to_class(p_school_id,p_class_id);
$$;

create or replace function private.can_read_student(p_school_id uuid,p_student_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select
    private.has_school_role(p_school_id,array['school_admin','secretary'])
    or private.is_student_self(p_school_id,p_student_id)
    or private.is_guardian_linked(p_school_id,p_student_id)
    or exists (
      select 1 from public.student_class_enrollments e
      where e.school_id=p_school_id and e.student_id=p_student_id
        and e.status='active' and e.starts_on<=current_date
        and (e.ends_on is null or e.ends_on>=current_date)
        and private.can_manage_class(p_school_id,e.class_id)
    );
$$;

create or replace function private.can_read_class(p_school_id uuid,p_class_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select
    private.has_school_role(p_school_id,array['school_admin','secretary','coordinator'])
    or private.is_staff_assigned_to_class(p_school_id,p_class_id)
    or exists (
      select 1 from public.student_class_enrollments e
      where e.school_id=p_school_id and e.class_id=p_class_id
        and e.status='active' and e.starts_on<=current_date
        and (e.ends_on is null or e.ends_on>=current_date)
        and (private.is_student_self(p_school_id,e.student_id)
          or private.is_guardian_linked(p_school_id,e.student_id))
    );
$$;

revoke all on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_school_member(uuid) to authenticated;
grant execute on function private.has_school_role(uuid,text[]) to authenticated;
grant execute on function private.is_staff_assigned_to_class(uuid,uuid) to authenticated;
grant execute on function private.is_student_self(uuid,uuid) to authenticated;
grant execute on function private.is_guardian_linked(uuid,uuid) to authenticated;
grant execute on function private.is_guardian_financial(uuid,uuid) to authenticated;
grant execute on function private.can_manage_class(uuid,uuid) to authenticated;
grant execute on function private.can_read_student(uuid,uuid) to authenticated;
grant execute on function private.can_read_class(uuid,uuid) to authenticated;

-- The database refuses anonymous access even where broad default grants exist.
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select,insert,update,delete on all tables in schema public to authenticated;
grant select on public.receivable_balances,public.payable_balances to authenticated;

alter table public.schools enable row level security;
alter table public.profiles enable row level security;
alter table public.school_memberships enable row level security;
alter table public.education_stages enable row level security;
alter table public.academic_years enable row level security;
alter table public.academic_terms enable row level security;
alter table public.school_classes enable row level security;
alter table public.subjects enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.school_contacts enable row level security;
alter table public.students enable row level security;
alter table public.student_guardians enable row level security;
alter table public.enrollments enable row level security;
alter table public.enrollment_contacts enable row level security;
alter table public.student_documents enable row level security;
alter table public.student_class_enrollments enable row level security;

create policy schools_member_read on public.schools
for select to authenticated using (private.is_school_member(id));
create policy schools_admin_update on public.schools
for update to authenticated using (private.has_school_role(id,array['school_admin']))
with check (private.has_school_role(id,array['school_admin']));

create policy profiles_self_read on public.profiles
for select to authenticated using (id=(select auth.uid()));
create policy profiles_self_insert on public.profiles
for insert to authenticated with check (id=(select auth.uid()));
create policy profiles_self_update on public.profiles
for update to authenticated using (id=(select auth.uid()))
with check (id=(select auth.uid()));

-- Membership creation is an administrative bootstrap operation. No member may promote itself.
create policy memberships_self_or_admin_read on public.school_memberships
for select to authenticated using (
  user_id=(select auth.uid()) or private.has_school_role(school_id,array['school_admin'])
);
create policy memberships_admin_insert on public.school_memberships
for insert to authenticated with check (private.has_school_role(school_id,array['school_admin']));
create policy memberships_admin_update on public.school_memberships
for update to authenticated using (private.has_school_role(school_id,array['school_admin']))
with check (private.has_school_role(school_id,array['school_admin']));

create policy education_stages_member_read on public.education_stages
for select to authenticated using (private.is_school_member(school_id));
create policy education_stages_admin_manage on public.education_stages
for all to authenticated using (private.has_school_role(school_id,array['school_admin']))
with check (private.has_school_role(school_id,array['school_admin']));

create policy academic_years_member_read on public.academic_years
for select to authenticated using (private.is_school_member(school_id));
create policy academic_years_admin_manage on public.academic_years
for all to authenticated using (private.has_school_role(school_id,array['school_admin']))
with check (private.has_school_role(school_id,array['school_admin']));

create policy academic_terms_member_read on public.academic_terms
for select to authenticated using (private.is_school_member(school_id));
create policy academic_terms_admin_manage on public.academic_terms
for all to authenticated using (private.has_school_role(school_id,array['school_admin']))
with check (private.has_school_role(school_id,array['school_admin']));

create policy school_classes_authorized_read on public.school_classes
for select to authenticated using (private.can_read_class(school_id,id));
create policy school_classes_admin_manage on public.school_classes
for all to authenticated using (private.has_school_role(school_id,array['school_admin','coordinator']))
with check (private.has_school_role(school_id,array['school_admin','coordinator']));

create policy subjects_member_read on public.subjects
for select to authenticated using (private.is_school_member(school_id));
create policy subjects_admin_manage on public.subjects
for all to authenticated using (private.has_school_role(school_id,array['school_admin','coordinator']))
with check (private.has_school_role(school_id,array['school_admin','coordinator']));

create policy staff_profiles_management_read on public.staff_profiles
for select to authenticated using (private.has_school_role(school_id,array['school_admin','secretary']));
create policy staff_profiles_admin_manage on public.staff_profiles
for all to authenticated using (private.has_school_role(school_id,array['school_admin']))
with check (private.has_school_role(school_id,array['school_admin']));

create policy school_contacts_secretary_or_self_read on public.school_contacts
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or portal_user_id=(select auth.uid())
);
create policy school_contacts_secretary_manage on public.school_contacts
for all to authenticated using (private.has_school_role(school_id,array['school_admin','secretary']))
with check (private.has_school_role(school_id,array['school_admin','secretary']));

create policy students_linked_read on public.students
for select to authenticated using (private.can_read_student(school_id,id));
create policy students_secretary_insert on public.students
for insert to authenticated with check (private.has_school_role(school_id,array['school_admin','secretary']));
create policy students_secretary_update on public.students
for update to authenticated using (private.has_school_role(school_id,array['school_admin','secretary']))
with check (private.has_school_role(school_id,array['school_admin','secretary']));

create policy student_guardians_linked_read on public.student_guardians
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or exists (
    select 1 from public.school_contacts c
    where c.school_id=student_guardians.school_id and c.id=student_guardians.contact_id
      and c.portal_user_id=(select auth.uid())
  )
);
create policy student_guardians_secretary_manage on public.student_guardians
for all to authenticated using (private.has_school_role(school_id,array['school_admin','secretary']))
with check (private.has_school_role(school_id,array['school_admin','secretary']));

create policy enrollments_secretary_or_applicant_read on public.enrollments
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or exists (
    select 1 from public.enrollment_contacts ec
    join public.school_contacts c on c.school_id=ec.school_id and c.id=ec.contact_id
    where ec.school_id=enrollments.school_id and ec.enrollment_id=enrollments.id
      and c.portal_user_id=(select auth.uid())
  )
);
create policy enrollments_secretary_insert on public.enrollments
for insert to authenticated with check (private.has_school_role(school_id,array['school_admin','secretary']));
create policy enrollments_secretary_update on public.enrollments
for update to authenticated using (private.has_school_role(school_id,array['school_admin','secretary']))
with check (private.has_school_role(school_id,array['school_admin','secretary']));

create policy enrollment_contacts_linked_read on public.enrollment_contacts
for select to authenticated using (
  private.has_school_role(school_id,array['school_admin','secretary'])
  or exists (
    select 1 from public.school_contacts c
    where c.school_id=enrollment_contacts.school_id and c.id=enrollment_contacts.contact_id
      and c.portal_user_id=(select auth.uid())
  )
);
create policy enrollment_contacts_secretary_manage on public.enrollment_contacts
for all to authenticated using (private.has_school_role(school_id,array['school_admin','secretary']))
with check (private.has_school_role(school_id,array['school_admin','secretary']));

-- Student documents are intentionally kept to secretariat/management until explicit
-- family-visibility and sensitive-document policy is approved by the school.
create policy student_documents_secretary_read on public.student_documents
for select to authenticated using (private.has_school_role(school_id,array['school_admin','secretary']));
create policy student_documents_secretary_insert on public.student_documents
for insert to authenticated with check (private.has_school_role(school_id,array['school_admin','secretary']));
create policy student_documents_secretary_update on public.student_documents
for update to authenticated using (private.has_school_role(school_id,array['school_admin','secretary']))
with check (private.has_school_role(school_id,array['school_admin','secretary']));

create policy student_class_enrollments_linked_read on public.student_class_enrollments
for select to authenticated using (private.can_read_student(school_id,student_id));
create policy student_class_enrollments_admin_manage on public.student_class_enrollments
for all to authenticated using (private.has_school_role(school_id,array['school_admin','secretary','coordinator']))
with check (private.has_school_role(school_id,array['school_admin','secretary','coordinator']));
