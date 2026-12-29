-- SoulNova timetable foundation.
alter table public.class_subjects
  add constraint class_subjects_id_school_unique unique (id, school_id),
  add constraint class_subjects_id_class_school_unique unique (id, class_id, school_id);

create table if not exists public.timetable_entries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  academic_year_id uuid not null,
  class_id uuid not null,
  section_id uuid,
  class_subject_id uuid not null,
  day_of_week smallint not null check (day_of_week between 1 and 7),
  starts_at time not null,
  ends_at time not null,
  room text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint timetable_time_valid check (ends_at > starts_at),
  constraint timetable_year_same_school foreign key (academic_year_id, school_id)
    references public.academic_years(id, school_id) on delete restrict,
  constraint timetable_class_same_school foreign key (class_id, school_id)
    references public.classes(id, school_id) on delete restrict,
  constraint timetable_section_same_class foreign key (section_id, class_id, school_id)
    references public.sections(id, class_id, school_id) on delete restrict,
  constraint timetable_subject_same_class foreign key (class_subject_id, class_id, school_id)
    references public.class_subjects(id, class_id, school_id) on delete restrict,
  constraint timetable_slot_unique unique nulls not distinct
    (school_id, class_id, section_id, day_of_week, starts_at)
);

create index if not exists timetable_school_class_day_idx
  on public.timetable_entries(school_id, class_id, day_of_week, starts_at);
create index if not exists timetable_teacher_subject_idx
  on public.timetable_entries(class_subject_id, day_of_week, starts_at);

alter table public.timetable_entries enable row level security;
create policy timetable_read on public.timetable_entries
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','teacher')
);
create policy timetable_manage on public.timetable_entries
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal'));
grant select, insert, update, delete on public.timetable_entries to authenticated;
