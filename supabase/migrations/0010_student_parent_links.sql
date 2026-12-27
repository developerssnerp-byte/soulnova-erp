-- Verified links power student and parent self-service without trusting user metadata.
alter table public.profiles
  add constraint profiles_id_school_unique unique (id, school_id);

create table if not exists public.student_profile_links (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null,
  profile_id uuid not null,
  relationship text not null check (relationship in ('student','parent')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint student_link_student_same_school foreign key (student_id, school_id)
    references public.students(id, school_id) on delete cascade,
  constraint student_link_profile_same_school foreign key (profile_id, school_id)
    references public.profiles(id, school_id) on delete cascade,
  constraint student_profile_link_unique unique (student_id, profile_id, relationship)
);
create index if not exists student_profile_links_profile_idx
  on public.student_profile_links(profile_id, school_id);
create index if not exists student_profile_links_student_idx
  on public.student_profile_links(student_id, school_id);

create or replace function public.validate_student_profile_link_role()
returns trigger
language plpgsql
set search_path = ''
as $$
declare linked_role text; linked_status text;
begin
  select role, account_status into linked_role, linked_status from public.profiles
  where id = new.profile_id and school_id = new.school_id;
  if linked_role is distinct from new.relationship then
    raise exception 'Linked profile role must match the relationship';
  end if;
  if linked_status is distinct from 'active' then
    raise exception 'Only active student or parent accounts can be linked';
  end if;
  return new;
end;
$$;
create trigger student_profile_link_role_guard
before insert or update on public.student_profile_links
for each row execute function public.validate_student_profile_link_role();

alter table public.student_profile_links enable row level security;
create policy student_profile_links_read on public.student_profile_links
for select to authenticated using (
  school_id = public.current_soul_school()
  and (profile_id = auth.uid()
    or public.current_soul_role() in ('school_admin','principal'))
);
create policy student_profile_links_manage on public.student_profile_links
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal'));
grant select, insert, update, delete on public.student_profile_links to authenticated;

create policy students_linked_self_read on public.students
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and exists (
    select 1 from public.student_profile_links l
    where l.student_id = students.id and l.school_id = students.school_id
      and l.profile_id = auth.uid() and l.relationship = public.current_soul_role()
  )
);

create policy enrollments_linked_self_read on public.student_enrollments
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and exists (
    select 1 from public.student_profile_links l
    where l.student_id = student_enrollments.student_id
      and l.school_id = student_enrollments.school_id
      and l.profile_id = auth.uid() and l.relationship = public.current_soul_role()
  )
);

create policy attendance_records_linked_self_read on public.attendance_records
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and exists (
    select 1 from public.student_profile_links l
    where l.student_id = attendance_records.student_id
      and l.school_id = attendance_records.school_id
      and l.profile_id = auth.uid() and l.relationship = public.current_soul_role()
  )
);

create policy attendance_sessions_linked_self_read on public.attendance_sessions
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and exists (
    select 1 from public.attendance_records ar
    join public.student_profile_links l
      on l.student_id = ar.student_id and l.school_id = ar.school_id
    where ar.session_id = attendance_sessions.id
      and l.profile_id = auth.uid()
      and l.relationship = public.current_soul_role()
  )
);

create policy fee_invoices_linked_self_read on public.fee_invoices
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and exists (
    select 1 from public.student_profile_links l
    where l.student_id = fee_invoices.student_id
      and l.school_id = fee_invoices.school_id
      and l.profile_id = auth.uid() and l.relationship = public.current_soul_role()
  )
);

create policy fee_payments_linked_self_read on public.fee_payments
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and exists (
    select 1 from public.fee_invoices i
    join public.student_profile_links l
      on l.student_id = i.student_id and l.school_id = i.school_id
    where i.id = fee_payments.invoice_id and i.school_id = fee_payments.school_id
      and l.profile_id = auth.uid()
      and l.relationship = public.current_soul_role()
  )
);


-- Linked students and parents can read non-sensitive academic labels for their enrolments.
create policy academic_years_linked_self_read on public.academic_years
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and exists (
    select 1 from public.student_profile_links l
    join public.student_enrollments e on e.student_id = l.student_id and e.school_id = l.school_id
    where l.profile_id = auth.uid() and l.relationship = public.current_soul_role()
      and l.school_id = academic_years.school_id
      and e.academic_year_id = academic_years.id
  )
);
create policy classes_linked_self_read on public.classes
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and exists (
    select 1 from public.student_profile_links l
    join public.student_enrollments e on e.student_id = l.student_id and e.school_id = l.school_id
    where l.profile_id = auth.uid() and l.relationship = public.current_soul_role()
      and l.school_id = classes.school_id and e.class_id = classes.id
  )
);
create policy sections_linked_self_read on public.sections
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and exists (
    select 1 from public.student_profile_links l
    join public.student_enrollments e on e.student_id = l.student_id and e.school_id = l.school_id
    where l.profile_id = auth.uid() and l.relationship = public.current_soul_role()
      and l.school_id = sections.school_id and e.section_id = sections.id
  )
);


create policy timetable_entries_linked_self_read on public.timetable_entries
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and exists (
    select 1 from public.student_profile_links l
    join public.student_enrollments e on e.student_id = l.student_id and e.school_id = l.school_id
    where l.profile_id = auth.uid() and l.relationship = public.current_soul_role()
      and l.school_id = timetable_entries.school_id
      and e.academic_year_id = timetable_entries.academic_year_id
      and e.class_id = timetable_entries.class_id
      and (timetable_entries.section_id is null or e.section_id = timetable_entries.section_id)
  )
);

create policy library_books_linked_self_read on public.library_books
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('student','parent')
  and exists (
    select 1 from public.student_profile_links l
    where l.school_id = library_books.school_id
      and l.profile_id = auth.uid()
      and l.relationship = public.current_soul_role()
  )
);
