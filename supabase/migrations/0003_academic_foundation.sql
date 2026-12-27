-- SoulNova academic foundation: school-scoped academic structure and student records.
-- Apply after 0001_initial_tenant_schema.sql and 0002_school_registration_details.sql.

create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint academic_year_dates_valid check (ends_on > starts_on),
  constraint academic_year_name_unique unique (school_id, name),
  constraint academic_year_id_school_unique unique (id, school_id)
);

create unique index if not exists academic_year_one_current_per_school
  on public.academic_years (school_id) where is_current;

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint classes_name_unique unique (school_id, name),
  constraint classes_id_school_unique unique (id, school_id)
);

create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null,
  name text not null,
  capacity integer check (capacity is null or capacity > 0),
  room text,
  class_teacher_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sections_class_same_school foreign key (class_id, school_id)
    references public.classes(id, school_id) on delete cascade,
  constraint sections_name_per_class unique (class_id, name),
  constraint sections_id_school_unique unique (id, school_id)
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  code text,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subjects_name_unique unique (school_id, name),
  constraint subjects_code_unique unique (school_id, code),
  constraint subjects_id_school_unique unique (id, school_id)
);

create table if not exists public.class_subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null,
  subject_id uuid not null,
  teacher_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint class_subjects_class_same_school foreign key (class_id, school_id)
    references public.classes(id, school_id) on delete cascade,
  constraint class_subjects_subject_same_school foreign key (subject_id, school_id)
    references public.subjects(id, school_id) on delete cascade,
  constraint class_subjects_unique unique (class_id, subject_id)
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  admission_number text not null,
  first_name text not null,
  last_name text,
  date_of_birth date,
  gender text,
  email text,
  phone text,
  address text,
  guardian_name text,
  guardian_phone text,
  admission_date date not null default current_date,
  status text not null default 'active'
    check (status in ('active','inactive','graduated','transferred','withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint students_admission_number_unique unique (school_id, admission_number),
  constraint students_id_school_unique unique (id, school_id)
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
  status text not null default 'enrolled'
    check (status in ('enrolled','promoted','completed','withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint enrollment_student_same_school foreign key (student_id, school_id)
    references public.students(id, school_id) on delete cascade,
  constraint enrollment_year_same_school foreign key (academic_year_id, school_id)
    references public.academic_years(id, school_id) on delete restrict,
  constraint enrollment_class_same_school foreign key (class_id, school_id)
    references public.classes(id, school_id) on delete restrict,
  constraint enrollment_section_same_school foreign key (section_id, school_id)
    references public.sections(id, school_id) on delete set null,
  constraint enrollment_one_per_year unique (student_id, academic_year_id),
  constraint enrollment_roll_unique unique (school_id, academic_year_id, class_id, section_id, roll_number)
);

create index if not exists academic_years_school_idx on public.academic_years(school_id);
create index if not exists classes_school_sort_idx on public.classes(school_id, sort_order);
create index if not exists sections_school_class_idx on public.sections(school_id, class_id);
create index if not exists subjects_school_idx on public.subjects(school_id);
create index if not exists class_subjects_school_class_idx on public.class_subjects(school_id, class_id);
create index if not exists students_school_status_idx on public.students(school_id, status);
create index if not exists enrollments_school_year_class_idx on public.student_enrollments(school_id, academic_year_id, class_id);
create index if not exists enrollments_student_idx on public.student_enrollments(student_id);

alter table public.academic_years enable row level security;
alter table public.classes enable row level security;
alter table public.sections enable row level security;
alter table public.subjects enable row level security;
alter table public.class_subjects enable row level security;
alter table public.students enable row level security;
alter table public.student_enrollments enable row level security;

-- School admins and principals maintain academic structure. Teachers have read-only
-- access to the academic catalogue within their own school.
do $policies$
declare
  table_name text;
begin
  foreach table_name in array array[
    'academic_years','classes','sections','subjects','class_subjects'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (
        school_id = public.current_soul_school()
        and public.current_soul_role() in (''school_admin'',''principal'',''teacher'')
      )',
      table_name || '_school_read', table_name
    );
    execute format(
      'create policy %I on public.%I for all to authenticated
       using (school_id = public.current_soul_school()
         and public.current_soul_role() in (''school_admin'',''principal''))
       with check (school_id = public.current_soul_school()
         and public.current_soul_role() in (''school_admin'',''principal''))',
      table_name || '_school_manage', table_name
    );
  end loop;
end
$policies$;

-- Student PII is restricted to school administrators and principals for now.
-- Dedicated student/parent self-service access will be added with verified profile links.
create policy students_school_read on public.students
for select to authenticated
using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','accountant','hr_manager')
);
create policy students_school_manage on public.students
for all to authenticated
using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal')
)
with check (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal')
);

create policy enrollments_school_read on public.student_enrollments
for select to authenticated
using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','teacher','accountant')
);
create policy enrollments_school_manage on public.student_enrollments
for all to authenticated
using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal')
)
with check (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal')
);

grant select, insert, update, delete on
  public.academic_years, public.classes, public.sections, public.subjects,
  public.class_subjects, public.students, public.student_enrollments
to authenticated;
