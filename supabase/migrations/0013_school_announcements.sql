-- SoulNova school announcements and per-user read receipts.
create table if not exists public.school_announcements (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  title text not null,
  body text not null,
  audience text[] not null default array[
    'school_admin','principal','accountant','hr_manager','teacher','student','parent','librarian','transport_manager'
  ]::text[],
  status text not null default 'draft' check (status in ('draft','published','archived')),
  publish_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint announcement_audience_nonempty check (cardinality(audience) > 0),
  constraint announcement_audience_valid check (audience <@ array[
    'school_admin','principal','accountant','hr_manager','teacher','student','parent','librarian','transport_manager'
  ]::text[]),
  constraint announcement_id_school_unique unique (id, school_id)
);
create table if not exists public.announcement_reads (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  announcement_id uuid not null,
  profile_id uuid not null,
  read_at timestamptz not null default now(),
  constraint announcement_read_same_school foreign key (announcement_id, school_id)
    references public.school_announcements(id, school_id) on delete cascade,
  constraint announcement_read_profile_same_school foreign key (profile_id, school_id)
    references public.profiles(id, school_id) on delete cascade,
  constraint announcement_read_unique unique (announcement_id, profile_id)
);
create index if not exists school_announcements_audience_idx
  on public.school_announcements(school_id, status, publish_at desc);
create index if not exists announcement_reads_profile_idx
  on public.announcement_reads(school_id, profile_id, read_at desc);
alter table public.school_announcements enable row level security;
alter table public.announcement_reads enable row level security;

create policy school_announcements_read on public.school_announcements
for select to authenticated using (
  school_id = public.current_soul_school()
  and (
    public.current_soul_role() in ('school_admin','principal')
    or (status = 'published'
      and public.current_soul_role() = any(audience)
      and (publish_at is null or publish_at <= now()))
  )
);
create policy school_announcements_manage on public.school_announcements
for all to authenticated
using (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal'))
with check (school_id = public.current_soul_school()
  and public.current_soul_role() in ('school_admin','principal'));

create policy announcement_reads_read on public.announcement_reads
for select to authenticated using (
  school_id = public.current_soul_school()
  and (profile_id = auth.uid()
    or public.current_soul_role() in ('school_admin','principal'))
);
create policy announcement_reads_insert on public.announcement_reads
for insert to authenticated with check (
  school_id = public.current_soul_school()
  and profile_id = auth.uid()
  and exists (
    select 1 from public.school_announcements a
    where a.id = announcement_reads.announcement_id
      and a.school_id = announcement_reads.school_id
      and a.status = 'published'
      and public.current_soul_role() = any(a.audience)
      and (a.publish_at is null or a.publish_at <= now())
  )
);
grant select, insert, update, delete on public.school_announcements to authenticated;
grant select, insert on public.announcement_reads to authenticated;
