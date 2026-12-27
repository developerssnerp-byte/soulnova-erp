-- SoulNova examinations and marks foundation.
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  academic_year_id uuid not null,
  name text not null,
  exam_type text not null default 'Assessment',
  starts_on date not null,
  ends_on date not null,
  status text not null default 'draft' check (status in ('draft','scheduled','published','archived')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exam_dates_valid check (ends_on >= starts_on),
  constraint exam_year_same_school foreign key (academic_year_id, school_id)
    references public.academic_years(id, school_id) on delete restrict,
  constraint exam_id_school_unique unique (id, school_id)
);
create table if not exists public.exam_subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  exam_id uuid not null,
  class_subject_id uuid not null,
  exam_date date not null,
  max_marks numeric(8,2) not null check (max_marks > 0),
  passing_marks numeric(8,2) not null default 0 check (passing_marks >= 0),
  created_at timestamptz not null default now(),
  constraint exam_subject_exam_same_school foreign key (exam_id, school_id)
    references public.exams(id, school_id) on delete cascade,
  constraint exam_subject_class_same_school foreign key (class_subject_id, school_id)
    references public.class_subjects(id, school_id) on delete restrict,
  constraint exam_subject_pass_marks_valid check (passing_marks <= max_marks),
  constraint exam_subject_unique unique (exam_id, class_subject_id),
  constraint exam_subject_id_school_unique unique (id, school_id)
);
create table if not exists public.exam_marks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  exam_subject_id uuid not null,
  student_id uuid not null,
  marks_obtained numeric(8,2),
  status text not null default 'marked' check (status in ('marked','absent','exempt')),
  remarks text,
  entered_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exam_mark_subject_same_school foreign key (exam_subject_id, school_id)
    references public.exam_subjects(id, school_id) on delete cascade,
  constraint exam_mark_student_same_school foreign key (student_id, school_id)
    references public.students(id, school_id) on delete cascade,
  constraint exam_mark_unique unique (exam_subject_id, student_id),
  constraint exam_mark_value_valid check (
    (status = 'marked' and marks_obtained is not null and marks_obtained >= 0)
    or (status in ('absent','exempt') and marks_obtained is null)
  )
);
create index if not exists exams_school_year_idx on public.exams(school_id, academic_year_id, starts_on);
create index if not exists exam_subjects_exam_date_idx on public.exam_subjects(exam_id, exam_date);
create index if not exists exam_marks_student_idx on public.exam_marks(school_id, student_id);

create or replace function public.validate_exam_mark_range()
returns trigger language plpgsql set search_path = '' as $$
declare maximum numeric(8,2);
begin
  select max_marks into maximum from public.exam_subjects
  where id = new.exam_subject_id and school_id = new.school_id;
  if maximum is null then raise exception 'Exam subject not found for this school'; end if;
  if new.status = 'marked' and new.marks_obtained > maximum then
    raise exception 'Marks obtained cannot exceed maximum marks';
  end if;
  return new;
end;
$$;
create trigger exam_mark_range_guard
before insert or update on public.exam_marks
for each row execute function public.validate_exam_mark_range();

alter table public.exams enable row level security;
alter table public.exam_subjects enable row level security;
alter table public.exam_marks enable row level security;

create policy exams_read on public.exams
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','teacher')
);
create policy exams_manage on public.exams
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal'));

create policy exam_subjects_read on public.exam_subjects
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','teacher')
);
create policy exam_subjects_manage on public.exam_subjects
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal'));

create policy exam_marks_read on public.exam_marks
for select to authenticated using (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal','teacher','accountant')
    or (public.current_soul_role() in ('student','parent') and exists (
      select 1 from public.student_profile_links l
      join public.exam_subjects es on es.id = exam_marks.exam_subject_id
      join public.exams ex on ex.id = es.exam_id and ex.school_id = es.school_id
      where l.student_id = exam_marks.student_id and l.school_id = exam_marks.school_id
        and l.profile_id = auth.uid() and l.relationship = public.current_soul_role()
        and ex.status = 'published'
    ))
  )
);
create policy exam_marks_manage on public.exam_marks
for all to authenticated
using (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or (public.current_soul_role() = 'teacher' and exists (
      select 1 from public.exam_subjects es
      join public.class_subjects cs on cs.id = es.class_subject_id and cs.school_id = es.school_id
      where es.id = exam_marks.exam_subject_id
        and cs.teacher_id = auth.uid()
        and es.school_id = exam_marks.school_id
    ))
  )
)
with check (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or (public.current_soul_role() = 'teacher' and exists (
      select 1 from public.exam_subjects es
      join public.class_subjects cs on cs.id = es.class_subject_id and cs.school_id = es.school_id
      where es.id = exam_marks.exam_subject_id
        and cs.teacher_id = auth.uid()
        and es.school_id = exam_marks.school_id
    ))
  )
);
grant select, insert, update, delete on public.exams, public.exam_subjects, public.exam_marks to authenticated;


create policy exams_linked_self_read on public.exams
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and status = 'published'
  and exists (
    select 1 from public.student_profile_links l
    join public.student_enrollments e on e.student_id = l.student_id and e.school_id = l.school_id
    where l.profile_id = auth.uid() and l.relationship = public.current_soul_role()
      and l.school_id = exams.school_id and e.academic_year_id = exams.academic_year_id
  )
);

create policy exam_subjects_linked_self_read on public.exam_subjects
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and exists (
    select 1 from public.exams ex
    join public.class_subjects cs on cs.id = exam_subjects.class_subject_id
      and cs.school_id = exam_subjects.school_id
    join public.student_profile_links l on l.school_id = exam_subjects.school_id
    join public.student_enrollments e on e.student_id = l.student_id and e.school_id = l.school_id
    where ex.id = exam_subjects.exam_id and ex.school_id = exam_subjects.school_id
      and ex.status = 'published'
      and l.profile_id = auth.uid() and l.relationship = public.current_soul_role()
      and e.academic_year_id = ex.academic_year_id and e.class_id = cs.class_id
  )
);


create policy class_subjects_linked_self_read on public.class_subjects
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and exists (
    select 1 from public.student_profile_links l
    join public.student_enrollments e on e.student_id = l.student_id and e.school_id = l.school_id
    where l.profile_id = auth.uid() and l.relationship = public.current_soul_role()
      and l.school_id = class_subjects.school_id
      and e.class_id = class_subjects.class_id
  )
);


-- Teachers may read only students and enrolments in classes where they are assigned.
drop policy if exists enrollments_school_read on public.student_enrollments;
create policy enrollments_school_read on public.student_enrollments
for select to authenticated using (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal','accountant')
    or (public.current_soul_role() = 'teacher' and exists (
      select 1 from public.class_subjects cs
      where cs.school_id = student_enrollments.school_id
        and cs.class_id = student_enrollments.class_id
        and cs.teacher_id = auth.uid()
    ))
  )
);

create policy students_teacher_assigned_read on public.students
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() = 'teacher'
  and exists (
    select 1 from public.student_enrollments e
    join public.class_subjects cs
      on cs.class_id = e.class_id and cs.school_id = e.school_id
    where e.student_id = students.id and e.school_id = students.school_id
      and cs.teacher_id = auth.uid()
  )
);
