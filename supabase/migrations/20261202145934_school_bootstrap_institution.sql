-- Idempotent tenant seed for the one school explicitly in scope.
-- Education-stage labels/order are pilot configuration and must be confirmed by the director.
insert into public.schools (
  id, slug, legal_name, display_name, status, locale, timezone
)
values (
  'f43ad7c9-6e5e-4d0a-a103-12d646beb6f0',
  'pincelmagico',
  'Centro Educacional Pincel Mágico',
  'Centro Educacional Pincel Mágico',
  'pilot',
  'pt-BR',
  'America/Bahia'
)
on conflict (slug) do nothing;

insert into public.education_stages (
  school_id, code, name, education_level, evaluation_mode, sequence_order, attendance_policy, evaluation_policy
)
select
  s.id, v.code, v.name, v.education_level, v.evaluation_mode, v.sequence_order,
  '{}'::jsonb, jsonb_build_object('requires_school_approval', true)
from public.schools s
cross join (values
  ('g2','Educação Infantil · G2','early_childhood','developmental',1),
  ('g3','Educação Infantil · G3','early_childhood','developmental',2),
  ('g4','Educação Infantil · G4','early_childhood','developmental',3),
  ('g5','Educação Infantil · G5','early_childhood','developmental',4),
  ('ef_1','Ensino Fundamental · 1º ano','elementary','numeric',5),
  ('ef_2','Ensino Fundamental · 2º ano','elementary','numeric',6),
  ('ef_3','Ensino Fundamental · 3º ano','elementary','numeric',7),
  ('ef_4','Ensino Fundamental · 4º ano','elementary','numeric',8),
  ('ef_5','Ensino Fundamental · 5º ano','elementary','numeric',9),
  ('ef_6','Ensino Fundamental · 6º ano','elementary','numeric',10),
  ('ef_7','Ensino Fundamental · 7º ano','elementary','numeric',11),
  ('ef_8','Ensino Fundamental · 8º ano','elementary','numeric',12),
  ('ef_9','Ensino Fundamental · 9º ano','elementary','numeric',13)
) as v(code,name,education_level,evaluation_mode,sequence_order)
where s.slug='pincelmagico'
on conflict (school_id,code) do nothing;

comment on table public.education_stages is
  'Initial stage labels are pilot values for Pincel Mágico and require director approval before activating academic years or grading policies.';
