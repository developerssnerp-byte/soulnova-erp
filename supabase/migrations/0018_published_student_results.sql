-- Student and parent portals can read results only after school publication.
create or replace view public.published_student_exam_results
with (security_barrier = true)
as
select
  em.id,
  em.school_id,
  em.student_id,
  ex.name as exam_name,
  es.exam_date,
  es.max_marks,
  es.passing_marks,
  em.marks_obtained,
  em.status as result_status
from public.exam_marks em
join public.exam_subjects es
  on es.id = em.exam_subject_id and es.school_id = em.school_id
join public.exams ex
  on ex.id = es.exam_id and ex.school_id = es.school_id
where em.school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and ex.status = 'published'
  and exists (
    select 1 from public.student_profile_links l
    where l.school_id = em.school_id
      and l.student_id = em.student_id
      and l.profile_id = auth.uid()
      and l.relationship = public.current_soul_role()
  );

revoke all on public.published_student_exam_results from public, anon;
grant select on public.published_student_exam_results to authenticated;
