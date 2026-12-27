-- Extend school onboarding records with the complete registration wizard data.
alter table public.schools
  add column if not exists website text,
  add column if not exists registration_number text,
  add column if not exists affiliation_number text,
  add column if not exists established_year integer,
  add column if not exists contacts jsonb not null default '{}'::jsonb,
  add column if not exists academic_settings jsonb not null default '{}'::jsonb,
  add column if not exists subscription_starts_on date,
  add column if not exists subscription_ends_on date,
  add column if not exists timezone text not null default 'Asia/Kolkata';

alter table public.profiles
  add column if not exists phone text;

alter table public.schools
  add constraint schools_subscription_dates_check
  check (
    subscription_starts_on is null
    or subscription_ends_on is null
    or subscription_ends_on >= subscription_starts_on
  );
