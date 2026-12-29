-- SoulNova staff compensation and payroll foundation.
create table if not exists public.staff_salary_profiles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  profile_id uuid not null,
  basic_salary numeric(12,2) not null check (basic_salary > 0),
  fixed_allowances numeric(12,2) not null default 0 check (fixed_allowances >= 0),
  standard_deductions numeric(12,2) not null default 0 check (standard_deductions >= 0),
  pay_frequency text not null default 'monthly' check (pay_frequency in ('monthly','weekly','biweekly')),
  effective_from date not null default current_date,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint salary_profile_staff_same_school foreign key (profile_id, school_id)
    references public.profiles(id, school_id) on delete restrict,
  constraint salary_profile_staff_unique unique (school_id, profile_id),
  constraint salary_profile_id_school_unique unique (id, school_id)
);

create table if not exists public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  pay_date date not null,
  status text not null default 'draft' check (status in ('draft','approved','paid','cancelled')),
  created_by uuid references public.profiles(id) on delete set null,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payroll_period_valid check (period_end >= period_start),
  constraint payroll_run_approved_metadata check (
    (approved_at is null and approved_by is null)
    or (approved_at is not null and approved_by is not null)
  ),
  constraint payroll_period_unique unique (school_id, period_start, period_end),
  constraint payroll_run_id_school_unique unique (id, school_id)
);

create table if not exists public.payroll_entries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  payroll_run_id uuid not null,
  salary_profile_id uuid not null,
  basic_pay numeric(12,2) not null check (basic_pay >= 0),
  allowances numeric(12,2) not null default 0 check (allowances >= 0),
  deductions numeric(12,2) not null default 0 check (deductions >= 0),
  net_pay numeric(12,2) generated always as (basic_pay + allowances - deductions) stored,
  status text not null default 'pending' check (status in ('pending','paid')),
  paid_at timestamptz,
  payment_reference text,
  created_at timestamptz not null default now(),
  constraint payroll_entry_net_nonnegative check (basic_pay + allowances >= deductions),
  constraint payroll_entry_run_same_school foreign key (payroll_run_id, school_id)
    references public.payroll_runs(id, school_id) on delete cascade,
  constraint payroll_entry_salary_same_school foreign key (salary_profile_id, school_id)
    references public.staff_salary_profiles(id, school_id) on delete restrict,
  constraint payroll_entry_unique unique (payroll_run_id, salary_profile_id),
  constraint payroll_entry_paid_metadata check (
    (status = 'pending' and paid_at is null)
    or (status = 'paid' and paid_at is not null)
  )
);

create index if not exists salary_profiles_school_active_idx
  on public.staff_salary_profiles(school_id, is_active);
create index if not exists payroll_runs_school_period_idx
  on public.payroll_runs(school_id, period_start desc);
create index if not exists payroll_entries_run_idx
  on public.payroll_entries(school_id, payroll_run_id, status);

alter table public.staff_salary_profiles enable row level security;
alter table public.payroll_runs enable row level security;
alter table public.payroll_entries enable row level security;

create policy salary_profiles_read on public.staff_salary_profiles
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','hr_manager','accountant')
);
create policy salary_profiles_manage on public.staff_salary_profiles
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','hr_manager'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','hr_manager'));

create policy payroll_runs_read on public.payroll_runs
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','hr_manager','accountant')
);
create policy payroll_runs_manage on public.payroll_runs
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','hr_manager'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','hr_manager'));

create policy payroll_entries_read on public.payroll_entries
for select to authenticated using (
  school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','hr_manager','accountant')
);
create policy payroll_entries_manage on public.payroll_entries
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','hr_manager'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal','hr_manager'));

grant select, insert, update, delete on public.staff_salary_profiles, public.payroll_runs, public.payroll_entries to authenticated;


create or replace function public.validate_salary_profile_staff_role()
returns trigger language plpgsql set search_path = '' as $$
declare staff_role text;
begin
  select role into staff_role from public.profiles
  where id = new.profile_id and school_id = new.school_id;
  if staff_role is null or staff_role not in
    ('school_admin','principal','accountant','hr_manager','teacher','librarian','transport_manager') then
    raise exception 'Only school staff profiles can have salary records';
  end if;
  return new;
end;
$$;
create trigger salary_profile_staff_role_guard
before insert or update on public.staff_salary_profiles
for each row execute function public.validate_salary_profile_staff_role();
