-- Teachers need a minimal, assignment-scoped roster without access to student PII.
create or replace view public.teacher_student_roster
with (security_barrier = true)
as
select
  s.id,
  s.school_id,
  s.admission_number,
  s.first_name,
  s.last_name,
  e.academic_year_id,
  e.class_id,
  e.section_id,
  e.roll_number,
  e.status as enrollment_status
from public.students s
join public.student_enrollments e
  on e.student_id = s.id and e.school_id = s.school_id
where s.school_id = public.current_soul_school()
  and public.current_soul_role() = 'teacher'
  and exists (
    select 1 from public.class_subjects cs
    where cs.school_id = e.school_id
      and cs.class_id = e.class_id
      and cs.teacher_id = auth.uid()
  );

revoke all on public.teacher_student_roster from public, anon;
grant select on public.teacher_student_roster to authenticated;
