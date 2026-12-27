-- SoulNova multi-tenant foundation
-- Apply only to a fresh Supabase project after reviewing the deployment checklist.
create extension if not exists pgcrypto;

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  school_code text not null unique,
  official_name text not null,
  display_name text not null,
  school_type text not null default 'Private',
  board text not null,
  email text not null,
  phone text not null,
  country text not null default 'India',
  state text not null,
  district text not null,
  city text not null,
  address text not null,
  postal_code text not null,
  academic_year text,
  subscription_plan text not null default 'Trial',
  subscription_status text not null default 'Trial'
    check (subscription_status in ('Trial','Active','Expired','Payment Due','Cancelled')),
  school_status text not null default 'Pending Verification'
    check (school_status in ('Draft','Pending Verification','Active','Suspended','Closed')),
  student_limit integer not null default 0 check (student_limit >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid references public.schools(id) on delete restrict,
  full_name text not null,
  role text not null check (role in (
    'super_admin','school_admin','principal','accountant','hr_manager',
    'teacher','student','parent','librarian','transport_manager'
  )),
  account_status text not null default 'invitation_pending'
    check (account_status in ('invitation_pending','active','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint super_admin_has_no_school check (role <> 'super_admin' or school_id is null),
  constraint school_roles_require_school check (role = 'super_admin' or school_id is not null)
);

create table if not exists public.school_modules (
  school_id uuid not null references public.schools(id) on delete cascade,
  module_key text not null,
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (school_id, module_key)
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete set null,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists profiles_school_id_idx on public.profiles(school_id);
create index if not exists audit_logs_school_created_idx on public.audit_logs(school_id, created_at desc);

-- Security-definer helpers avoid recursive RLS evaluation on profiles.
create or replace function public.current_soul_role()
returns text language sql stable security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and account_status = 'active'
$$;

create or replace function public.current_soul_school()
returns uuid language sql stable security definer
set search_path = public
as $$
  select school_id from public.profiles where id = auth.uid() and account_status = 'active'
$$;

alter table public.schools enable row level security;
alter table public.profiles enable row level security;
alter table public.school_modules enable row level security;
alter table public.audit_logs enable row level security;

-- Platform administrators are provisioned through a trusted server process.
create policy "schools_read_scope" on public.schools
for select to authenticated
using (public.current_soul_role() = 'super_admin' or id = public.current_soul_school());

create policy "schools_super_admin_manage" on public.schools
for all to authenticated
using (public.current_soul_role() = 'super_admin')
with check (public.current_soul_role() = 'super_admin');

create policy "profiles_read_scope" on public.profiles
for select to authenticated
using (
  id = auth.uid()
  or public.current_soul_role() = 'super_admin'
  or (school_id = public.current_soul_school() and public.current_soul_role() in ('school_admin','principal','hr_manager'))
);

create policy "school_modules_read_scope" on public.school_modules
for select to authenticated
using (school_id = public.current_soul_school() or public.current_soul_role() = 'super_admin');

create policy "school_modules_super_admin_manage" on public.school_modules
for all to authenticated
using (public.current_soul_role() = 'super_admin')
with check (public.current_soul_role() = 'super_admin');

create policy "audit_logs_read_scope" on public.audit_logs
for select to authenticated
using (
  public.current_soul_role() = 'super_admin'
  or (school_id = public.current_soul_school() and public.current_soul_role() in ('school_admin','principal'))
);

-- No client-side INSERT/UPDATE/DELETE policy is intentionally provided for
-- profiles or audit_logs. Trusted server-side functions must perform provisioning
-- and append audit events; never expose the Supabase service-role key to a browser.
