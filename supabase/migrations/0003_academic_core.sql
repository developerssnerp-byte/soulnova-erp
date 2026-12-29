-- SoulNova academic foundation: years, classes, sections, subjects, enrollment,
-- attendance, homework, assessments and marks. School-scoped RLS is enabled on
-- every table. Apply to a development Supabase project first.
create extension if not exists pgcrypto;

create or replace function public.soul_can_manage_academics(target_school uuid)
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.account_status = 'active'
      and p.school_id = target_school
      and p.role in ('school_admin','principal')
  )
$$;

create or replace function public.soul_can_teach_class(target_school uuid, target_class uuid)
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.account_status = 'active'
      and p.school_id = target_school
      and p.role in ('teacher','school_admin','principal')
  )
$$;

create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  unique (school_id, name),
  unique (id, school_id)
);
create unique index if not exists academic_year_one_current_per_school
  on public.academic_years(school_id) where is_current;

create table if not exists public.school_classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (school_id, name),
  unique (id, school_id)
);

create table if not exists public.class_sections (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null,
  name text not null,
  room text,
  class_teacher_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (class_id, school_id) references public.school_classes(id, school_id) on delete cascade,
  foreign key (class_teacher_id) references public.profiles(id),
  unique (class_id, name),
  unique (id, school_id)
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  subject_code text,
  created_at timestamptz not null default now(),
  unique (school_id, name),
  unique (id, school_id)
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  profile_id uuid unique references public.profiles(id) on delete set null,
  admission_number text not null,
  first_name text not null,
  last_name text,
  date_of_birth date,
  gender text,
  admission_date date not null default current_date,
  status text not null default 'active' check (status in ('active','inactive','graduated','transferred')),
  guardian_name text,
  guardian_phone text,
  guardian_email text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, admission_number),
  unique (id, school_id)
);

create table if not exists public.student_enrollments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null,
  academic_year_id uuid not null,
  class_id uuid not null,
  section_id uuid,
  roll_number text,
  enrolled_on date not null default current_date,
  status text not null default 'active' check (status in ('active','promoted','withdrawn')),
  created_at timestamptz not null default now(),
  foreign key (student_id, school_id) references public.students(id, school_id) on delete cascade,
  foreign key (academic_year_id, school_id) references public.academic_years(id, school_id),
  foreign key (class_id, school_id) references public.school_classes(id, school_id),
  foreign key (section_id, school_id) references public.class_sections(id, school_id),
  unique (student_id, academic_year_id),
  unique (id, school_id)
);

create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null,
  class_id uuid not null,
  section_id uuid,
  attendance_date date not null,
  status text not null check (status in ('present','absent','late','excused')),
  marked_by uuid not null references public.profiles(id),
  remarks text,
  created_at timestamptz not null default now(),
  foreign key (student_id, school_id) references public.students(id, school_id) on delete cascade,
  foreign key (class_id, school_id) references public.school_classes(id, school_id),
  foreign key (section_id, school_id) references public.class_sections(id, school_id),
  unique (student_id, attendance_date)
);
create index if not exists attendance_school_date_idx on public.attendance_records(school_id, attendance_date desc);

create table if not exists public.homework (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null,
  section_id uuid,
  subject_id uuid not null,
  teacher_id uuid not null references public.profiles(id),
  title text not null,
  instructions text not null,
  assigned_on date not null default current_date,
  due_on date not null,
  attachment_url text,
  created_at timestamptz not null default now(),
  foreign key (class_id, school_id) references public.school_classes(id, school_id),
  foreign key (section_id, school_id) references public.class_sections(id, school_id),
  foreign key (subject_id, school_id) references public.subjects(id, school_id),
  check (due_on >= assigned_on)
);

create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  academic_year_id uuid not null,
  class_id uuid not null,
  subject_id uuid not null,
  title text not null,
  assessment_type text not null default 'exam',
  held_on date,
  max_marks numeric(8,2) not null check (max_marks > 0),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  foreign key (academic_year_id, school_id) references public.academic_years(id, school_id),
  foreign key (class_id, school_id) references public.school_classes(id, school_id),
  foreign key (subject_id, school_id) references public.subjects(id, school_id),
  unique (id, school_id)
);

create table if not exists public.assessment_marks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  assessment_id uuid not null,
  student_id uuid not null,
  marks_obtained numeric(8,2) not null check (marks_obtained >= 0),
  remarks text,
  entered_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now(),
  foreign key (assessment_id, school_id) references public.assessments(id, school_id) on delete cascade,
  foreign key (student_id, school_id) references public.students(id, school_id) on delete cascade,
  unique (assessment_id, student_id)
);

-- RLS policies: school staff see only their school. Students/parents receive
-- self/linked-student read policies in the next identity-link migration.
do $$
declare t text;
begin
  foreach t in array array[
    'academic_years','school_classes','class_sections','subjects','students',
    'student_enrollments','attendance_records','homework','assessments','assessment_marks'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_school_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (school_id = public.current_soul_school() or public.current_soul_role() = ''super_admin'')', t || '_school_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_school_manage', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.soul_can_manage_academics(school_id)) with check (public.soul_can_manage_academics(school_id))', t || '_school_manage', t);
  end loop;
end $$;

-- Teachers may record attendance and homework/assessment marks only within
-- their assigned school. Fine-grained class/subject assignment checks are
-- added with the timetable and teacher-assignment migration.
drop policy if exists attendance_teacher_insert on public.attendance_records;
create policy attendance_teacher_insert on public.attendance_records
for insert to authenticated
with check (
  school_id = public.current_soul_school()
  and public.current_soul_role() = 'teacher'
  and marked_by = auth.uid()
);
drop policy if exists attendance_teacher_update on public.attendance_records;
create policy attendance_teacher_update on public.attendance_records
for update to authenticated
using (school_id = public.current_soul_school() and public.current_soul_role() = 'teacher' and marked_by = auth.uid())
with check (school_id = public.current_soul_school() and public.current_soul_role() = 'teacher' and marked_by = auth.uid());

drop policy if exists homework_teacher_insert on public.homework;
create policy homework_teacher_insert on public.homework
for insert to authenticated
with check (school_id = public.current_soul_school() and public.current_soul_role() = 'teacher' and teacher_id = auth.uid());

drop policy if exists assessments_teacher_insert on public.assessments;
create policy assessments_teacher_insert on public.assessments
for insert to authenticated
with check (school_id = public.current_soul_school() and public.current_soul_role() = 'teacher' and created_by = auth.uid());

drop policy if exists marks_teacher_manage on public.assessment_marks;
create policy marks_teacher_manage on public.assessment_marks
for all to authenticated
using (school_id = public.current_soul_school() and public.current_soul_role() = 'teacher' and entered_by = auth.uid())
with check (school_id = public.current_soul_school() and public.current_soul_role() = 'teacher' and entered_by = auth.uid());

create or replace function public.soul_validate_assessment_marks()
returns trigger language plpgsql
set search_path = public
as $$
declare max_allowed numeric(8,2);
begin
  select max_marks into max_allowed from public.assessments
  where id = new.assessment_id and school_id = new.school_id;
  if max_allowed is null or new.marks_obtained > max_allowed then
    raise exception 'Marks must be between zero and the assessment maximum';
  end if;
  return new;
end;
$$;
drop trigger if exists assessment_marks_validate on public.assessment_marks;
create trigger assessment_marks_validate before insert or update on public.assessment_marks
for each row execute function public.soul_validate_assessment_marks();
