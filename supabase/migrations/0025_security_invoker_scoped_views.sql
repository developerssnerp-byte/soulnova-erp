-- Move carefully scoped data access into private SECURITY DEFINER functions and
-- make all public views SECURITY INVOKER. The private schema is not exposed by PostgREST.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.teacher_student_roster()
returns table (
  id uuid, school_id uuid, admission_number text, first_name text, last_name text,
  academic_year_id uuid, class_id uuid, section_id uuid, roll_number text,
  enrollment_status text
)
language sql stable security definer
set search_path=''
as $fn$
  select s.id,s.school_id,s.admission_number,s.first_name,s.last_name,
    e.academic_year_id,e.class_id,e.section_id,e.roll_number,e.status
  from public.students s
  join public.student_enrollments e
    on e.student_id=s.id and e.school_id=s.school_id
  where s.school_id=public.current_soul_school()
    and public.current_soul_role()='teacher'
    and exists (
      select 1 from public.class_subjects cs
      where cs.school_id=e.school_id and cs.class_id=e.class_id
        and cs.teacher_id=(select auth.uid())
    );
$fn$;

create or replace function private.parent_teacher_directory()
returns table (
  school_id uuid, student_id uuid, teacher_profile_id uuid, teacher_name text,
  class_subject_id uuid, subject_name text
)
language sql stable security definer
set search_path=''
as $fn$
  select distinct l.school_id,l.student_id,p.id,p.full_name,cs.id,sub.name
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
  where l.profile_id=(select auth.uid()) and l.relationship='parent'
    and l.school_id=public.current_soul_school()
    and public.current_soul_role()='parent'
    and e.status='enrolled' and ay.is_current=true;
$fn$;

create or replace function private.published_student_exam_results()
returns table (
  id uuid, school_id uuid, student_id uuid, exam_name text, subject_name text,
  exam_date date, max_marks numeric(8,2), passing_marks numeric(8,2),
  marks_obtained numeric(8,2), result_status text
)
language sql stable security definer
set search_path=''
as $fn$
  select em.id,em.school_id,em.student_id,ex.name,sub.name,es.exam_date,
    es.max_marks,es.passing_marks,em.marks_obtained,em.status
  from public.exam_marks em
  join public.exam_subjects es on es.id=em.exam_subject_id and es.school_id=em.school_id
  join public.exams ex on ex.id=es.exam_id and ex.school_id=em.school_id
  join public.class_subjects cs on cs.id=es.class_subject_id and cs.school_id=em.school_id
  join public.subjects sub on sub.id=cs.subject_id and sub.school_id=cs.school_id
  where em.school_id=public.current_soul_school()
    and public.current_soul_role() in ('student','parent')
    and ex.status='published'
    and exists (
      select 1 from public.student_profile_links l
      where l.school_id=em.school_id and l.student_id=em.student_id
        and l.profile_id=(select auth.uid())
        and l.relationship=public.current_soul_role()
    );
$fn$;

create or replace function private.student_portal_timetable()
returns table (
  id uuid, school_id uuid, student_id uuid, day_of_week smallint,
  starts_at time, ends_at time, room text, subject_name text
)
language sql stable security definer
set search_path=''
as $fn$
  select t.id,t.school_id,e.student_id,t.day_of_week,t.starts_at,t.ends_at,t.room,sub.name
  from public.timetable_entries t
  join public.student_enrollments e
    on e.school_id=t.school_id and e.academic_year_id=t.academic_year_id
    and e.class_id=t.class_id and (t.section_id is null or e.section_id=t.section_id)
  join public.student_profile_links l
    on l.school_id=e.school_id and l.student_id=e.student_id
  join public.class_subjects cs on cs.id=t.class_subject_id and cs.school_id=t.school_id
  join public.subjects sub on sub.id=cs.subject_id and sub.school_id=cs.school_id
  where t.school_id=public.current_soul_school()
    and public.current_soul_role() in ('student','parent')
    and l.profile_id=(select auth.uid())
    and l.relationship=public.current_soul_role()
    and e.status='enrolled';
$fn$;

create or replace function private.published_student_report_cards()
returns table (
  school_id uuid, student_id uuid, admission_number text, first_name text, last_name text,
  exam_id uuid, exam_name text, academic_year_id uuid, subject_count integer,
  marks_obtained numeric, maximum_marks numeric, percentage numeric,
  subjects_passed integer, result text
)
language sql stable security definer
set search_path=''
as $fn$
  select em.school_id,em.student_id,s.admission_number,s.first_name,s.last_name,
    ex.id,ex.name,ex.academic_year_id,count(*)::integer,
    sum(coalesce(em.marks_obtained,0))::numeric(10,2),
    sum(es.max_marks)::numeric(10,2),
    round((sum(coalesce(em.marks_obtained,0))/nullif(sum(es.max_marks),0))*100,2),
    count(*) filter(where coalesce(em.marks_obtained,0)>=es.passing_marks)::integer,
    case when bool_and(coalesce(em.marks_obtained,0)>=es.passing_marks)
      then 'Pass' else 'Needs improvement' end
  from public.exam_marks em
  join public.students s on s.id=em.student_id and s.school_id=em.school_id
  join public.exam_subjects es on es.id=em.exam_subject_id and es.school_id=em.school_id
  join public.exams ex on ex.id=es.exam_id and ex.school_id=em.school_id
  where em.school_id=public.current_soul_school()
    and ex.status='published'
    and (
      public.current_soul_role() in ('school_admin','principal')
      or exists (select 1 from public.student_profile_links l
        where l.school_id=em.school_id and l.student_id=em.student_id
          and l.profile_id=(select auth.uid())
          and l.relationship=public.current_soul_role())
    )
  group by em.school_id,em.student_id,s.admission_number,s.first_name,s.last_name,
    ex.id,ex.name,ex.academic_year_id;
$fn$;

create or replace function private.transport_student_roster()
returns table (
  student_id uuid, school_id uuid, admission_number text, first_name text, last_name text,
  academic_year_id uuid, class_id uuid, class_name text, section_id uuid,
  section_name text, roll_number text
)
language sql stable security definer
set search_path=''
as $fn$
  select s.id,s.school_id,s.admission_number,s.first_name,s.last_name,
    e.academic_year_id,e.class_id,c.name,e.section_id,sec.name,e.roll_number
  from public.students s
  join public.student_enrollments e on e.student_id=s.id and e.school_id=s.school_id
  join public.academic_years ay on ay.id=e.academic_year_id and ay.school_id=e.school_id
  join public.classes c on c.id=e.class_id and c.school_id=e.school_id
  left join public.sections sec on sec.id=e.section_id and sec.school_id=e.school_id
  where s.school_id=public.current_soul_school()
    and public.current_soul_role() in ('school_admin','principal','transport_manager')
    and e.status='enrolled' and ay.is_current=true;
$fn$;

grant execute on function private.teacher_student_roster() to authenticated;
grant execute on function private.parent_teacher_directory() to authenticated;
grant execute on function private.published_student_exam_results() to authenticated;
grant execute on function private.student_portal_timetable() to authenticated;
grant execute on function private.published_student_report_cards() to authenticated;
grant execute on function private.transport_student_roster() to authenticated;

create or replace view public.teacher_student_roster
with (security_invoker=true,security_barrier=true)
as select * from private.teacher_student_roster();
create or replace view public.parent_teacher_directory
with (security_invoker=true,security_barrier=true)
as select * from private.parent_teacher_directory();
create or replace view public.published_student_exam_results
with (security_invoker=true,security_barrier=true)
as select id,school_id,student_id,exam_name,subject_name,exam_date,
  max_marks::numeric(8,2) as max_marks,passing_marks::numeric(8,2) as passing_marks,
  marks_obtained::numeric(8,2) as marks_obtained,result_status
from private.published_student_exam_results();
create or replace view public.student_portal_timetable
with (security_invoker=true,security_barrier=true)
as select * from private.student_portal_timetable();
create or replace view public.published_student_report_cards
with (security_invoker=true,security_barrier=true)
as select school_id,student_id,admission_number,first_name,last_name,exam_id,exam_name,
  academic_year_id,subject_count,marks_obtained::numeric(10,2) as marks_obtained,
  maximum_marks::numeric(10,2) as maximum_marks,percentage,subjects_passed,result
from private.published_student_report_cards();
create or replace view public.transport_student_roster
with (security_invoker=true,security_barrier=true)
as select * from private.transport_student_roster();

revoke all on public.teacher_student_roster,public.parent_teacher_directory,
  public.published_student_exam_results,public.student_portal_timetable,
  public.published_student_report_cards,public.transport_student_roster
from public,anon;
grant select on public.teacher_student_roster,public.parent_teacher_directory,
  public.published_student_exam_results,public.student_portal_timetable,
  public.published_student_report_cards,public.transport_student_roster
to authenticated;
