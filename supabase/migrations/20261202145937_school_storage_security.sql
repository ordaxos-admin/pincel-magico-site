-- Private Storage bucket and tenant-scoped object access.
-- The bucket is private. Student/guardian downloads require a verified document
-- and an explicit relationship. Pre-enrollment documents remain secretariat-only.
insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
values (
  'school-private-documents',
  'school-private-documents',
  false,
  26214400,
  array['application/pdf','image/jpeg','image/png']
)
on conflict (id) do update
set public=false,
    file_size_limit=excluded.file_size_limit,
    allowed_mime_types=excluded.allowed_mime_types;

alter table storage.objects enable row level security;

-- Families may query metadata only after the secretary verifies a student document.
create policy student_documents_verified_linked_read on public.student_documents
for select to authenticated using (
  status='verified'
  and student_id is not null
  and (
    private.is_student_self(school_id,student_id)
    or private.is_guardian_linked(school_id,student_id)
  )
);

create policy school_private_documents_select on storage.objects
for select to authenticated using (
  bucket_id='school-private-documents'
  and exists (
    select 1
    from public.student_documents d
    where d.storage_bucket=storage.objects.bucket_id
      and d.storage_object_key=storage.objects.name
      and (
        private.has_school_role(d.school_id,array['school_admin','secretary'])
        or (
          d.status='verified'
          and d.student_id is not null
          and (
            private.is_student_self(d.school_id,d.student_id)
            or private.is_guardian_linked(d.school_id,d.student_id)
          )
        )
      )
  )
);

create policy school_private_documents_insert on storage.objects
for insert to authenticated with check (
  bucket_id='school-private-documents'
  and exists (
    select 1
    from public.student_documents d
    where d.storage_bucket=storage.objects.bucket_id
      and d.storage_object_key=storage.objects.name
      and d.status='pending_upload'
      and d.uploaded_by=(select auth.uid())
      and private.has_school_role(d.school_id,array['school_admin','secretary'])
  )
);

-- No client UPDATE or DELETE policy: replacement/removal is a separately audited
-- administrative workflow and must not silently mutate a stored school document.
