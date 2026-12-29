-- Student and parent portals can read results only after school publication.
create or replace view public.published_student_exam_results
with (security_barrier = true)
as
select
  em.id,
  em.school_id,
  em.student_id,
  ex.name as exam_name,
  sub.name as subject_name,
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
join public.class_subjects cs
  on cs.id = es.class_subject_id and cs.school_id = es.school_id
join public.subjects sub
  on sub.id = cs.subject_id and sub.school_id = cs.school_id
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


-- Student and parent timetable view includes only the linked child's enrolled classes.
create or replace view public.student_portal_timetable
with (security_barrier = true)
as
select
  t.id,
  t.school_id,
  e.student_id,
  t.day_of_week,
  t.starts_at,
  t.ends_at,
  t.room,
  sub.name as subject_name
from public.timetable_entries t
join public.student_enrollments e
  on e.school_id = t.school_id
 and e.academic_year_id = t.academic_year_id
 and e.class_id = t.class_id
 and (t.section_id is null or e.section_id = t.section_id)
join public.student_profile_links l
  on l.school_id = e.school_id and l.student_id = e.student_id
join public.class_subjects cs
  on cs.id = t.class_subject_id and cs.school_id = t.school_id
join public.subjects sub
  on sub.id = cs.subject_id and sub.school_id = cs.school_id
where t.school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and l.profile_id = auth.uid()
  and l.relationship = public.current_soul_role()
  and e.status = 'enrolled';

revoke all on public.student_portal_timetable from public, anon;
grant select on public.student_portal_timetable to authenticated;
