-- SoulNova attendance foundation. Depends on academic foundation and admissions migrations.
-- The section FK enforces that a selected section belongs to the selected class and school.
-- NULLS NOT DISTINCT prevents duplicate full-class sessions when section_id is NULL.
alter table public.sections
  add constraint sections_id_class_school_unique unique (id, class_id, school_id);

-- Tighten the earlier enrollment FK so a section cannot be assigned to a different class.
alter table public.student_enrollments
  drop constraint if exists enrollment_section_same_school;
alter table public.student_enrollments
  add constraint enrollment_section_same_class foreign key (section_id, class_id, school_id)
    references public.sections(id, class_id, school_id) on delete restrict;

create table if not exists public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  academic_year_id uuid not null,
  class_id uuid not null,
  section_id uuid,
  attendance_date date not null,
  period_label text not null default 'Full day',
  marked_by uuid references public.profiles(id) on delete set null,
  notes text,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_year_same_school foreign key (academic_year_id, school_id)
    references public.academic_years(id, school_id) on delete restrict,
  constraint attendance_class_same_school foreign key (class_id, school_id)
    references public.classes(id, school_id) on delete restrict,
  constraint attendance_section_same_class foreign key (section_id, class_id, school_id)
    references public.sections(id, class_id, school_id) on delete restrict,
  constraint attendance_session_unique unique nulls not distinct
    (school_id, class_id, section_id, attendance_date, period_label),
  constraint attendance_session_id_school_unique unique (id, school_id)
);

create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  session_id uuid not null,
  student_id uuid not null,
  status text not null check (status in ('present','absent','late','excused','half_day')),
  check_in_at timestamptz,
  remarks text,
  marked_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_record_session_same_school foreign key (session_id, school_id)
    references public.attendance_sessions(id, school_id) on delete cascade,
  constraint attendance_record_student_same_school foreign key (student_id, school_id)
    references public.students(id, school_id) on delete cascade,
  constraint attendance_record_once unique (session_id, student_id)
);

create index if not exists attendance_sessions_school_date_idx
  on public.attendance_sessions(school_id, attendance_date desc);
create index if not exists attendance_sessions_class_date_idx
  on public.attendance_sessions(school_id, class_id, attendance_date desc);
create index if not exists attendance_records_student_idx
  on public.attendance_records(school_id, student_id, created_at desc);
create index if not exists attendance_records_session_status_idx
  on public.attendance_records(session_id, status);

alter table public.attendance_sessions enable row level security;
alter table public.attendance_records enable row level security;

create policy attendance_sessions_read on public.attendance_sessions
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','teacher','accountant','hr_manager')
);
create policy attendance_sessions_manage on public.attendance_sessions
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','teacher'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','teacher'));

create policy attendance_records_read on public.attendance_records
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','teacher','accountant','hr_manager')
);
create policy attendance_records_manage on public.attendance_records
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','teacher'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','teacher'));

grant select, insert, update, delete on
  public.attendance_sessions, public.attendance_records to authenticated;
