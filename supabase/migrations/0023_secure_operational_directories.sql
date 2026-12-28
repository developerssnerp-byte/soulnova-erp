-- Narrow directory views for operational roles without broad student/profile PII access.
create or replace view public.transport_student_roster
with (security_barrier=true)
as
select
  s.id as student_id,
  s.school_id,
  s.admission_number,
  s.first_name,
  s.last_name,
  e.academic_year_id,
  e.class_id,
  c.name as class_name,
  e.section_id,
  sec.name as section_name,
  e.roll_number
from public.students s
join public.student_enrollments e
  on e.student_id=s.id and e.school_id=s.school_id
join public.academic_years ay
  on ay.id=e.academic_year_id and ay.school_id=e.school_id
join public.classes c
  on c.id=e.class_id and c.school_id=e.school_id
left join public.sections sec
  on sec.id=e.section_id and sec.school_id=e.school_id
where s.school_id=public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','transport_manager')
  and e.status='enrolled'
  and ay.is_current=true;

revoke all on public.transport_student_roster from public,anon;
grant select on public.transport_student_roster to authenticated;

create or replace view public.parent_teacher_directory
with (security_barrier=true)
as
select distinct
  l.school_id,
  l.student_id,
  p.id as teacher_profile_id,
  p.full_name as teacher_name,
  cs.id as class_subject_id,
  sub.name as subject_name
from public.student_profile_links l
join public.student_enrollments e
  on e.student_id=l.student_id and e.school_id=l.school_id
join public.academic_years ay
  on ay.id=e.academic_year_id and ay.school_id=e.school_id
join public.class_subjects cs
  on cs.school_id=e.school_id and cs.class_id=e.class_id
join public.profiles p
  on p.id=cs.teacher_id and p.school_id=cs.school_id and p.account_status='active'
join public.subjects sub
  on sub.id=cs.subject_id and sub.school_id=cs.school_id
where l.profile_id=(select auth.uid())
  and l.relationship='parent'
  and l.school_id=public.current_soul_school()
  and public.current_soul_role()='parent'
  and e.status='enrolled'
  and ay.is_current=true;

revoke all on public.parent_teacher_directory from public,anon;
grant select on public.parent_teacher_directory to authenticated;
