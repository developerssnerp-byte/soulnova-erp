-- SoulNova admissions workflow.
-- Depends on 0003_academic_foundation.sql. Apply only after migration history is reconciled.
create table if not exists public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  application_number text not null,
  academic_year_id uuid not null,
  applying_class_id uuid not null,
  applicant_first_name text not null,
  applicant_last_name text,
  date_of_birth date,
  gender text,
  guardian_name text not null,
  guardian_relationship text,
  guardian_email text,
  guardian_phone text not null,
  address text,
  previous_school text,
  notes text,
  status text not null default 'submitted'
    check (status in ('draft','submitted','under_review','approved','rejected','withdrawn')),
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  decision_note text,
  converted_student_id uuid,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint admission_application_number_unique unique (school_id, application_number),
  constraint admission_application_year_same_school foreign key (academic_year_id, school_id)
    references public.academic_years(id, school_id) on delete restrict,
  constraint admission_application_class_same_school foreign key (applying_class_id, school_id)
    references public.classes(id, school_id) on delete restrict,
  constraint admission_application_student_same_school foreign key (converted_student_id, school_id)
    references public.students(id, school_id) on delete restrict,
  constraint admission_review_metadata_consistent check (
    (reviewed_at is null and reviewed_by is null)
    or (reviewed_at is not null and reviewed_by is not null)
  ),
  constraint admission_approved_requires_student check (
    status <> 'approved' or converted_student_id is not null
  ),
  constraint admission_dob_not_future check (
    date_of_birth is null or date_of_birth <= current_date
  )
);

create index if not exists admission_applications_school_status_idx
  on public.admission_applications (school_id, status, created_at desc);
create index if not exists admission_applications_school_year_class_idx
  on public.admission_applications (school_id, academic_year_id, applying_class_id);
create index if not exists admission_applications_guardian_phone_idx
  on public.admission_applications (school_id, guardian_phone);

alter table public.admission_applications enable row level security;

-- Admissions contain child and guardian personal information. Access is limited
-- to school administrators and principals within the user's own school.
create policy admission_applications_school_read
on public.admission_applications
for select to authenticated
using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal')
);

create policy admission_applications_school_insert
on public.admission_applications
for insert to authenticated
with check (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal')
);

create policy admission_applications_school_update
on public.admission_applications
for update to authenticated
using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal')
)
with check (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal')
);

create policy admission_applications_school_delete
on public.admission_applications
for delete to authenticated
using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal')
);

grant select, insert, update, delete on public.admission_applications to authenticated;
