-- Serialize overlapping leave checks per staff member and enforce them in the database.
create or replace function public.prevent_overlapping_staff_leave()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if new.status not in ('pending','approved') then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.school_id::text || ':' || new.profile_id::text, 0)
  );

  if exists (
    select 1
    from public.staff_leave_requests existing
    where existing.school_id = new.school_id
      and existing.profile_id = new.profile_id
      and existing.id is distinct from new.id
      and existing.status in ('pending','approved')
      and existing.starts_on <= new.ends_on
      and existing.ends_on >= new.starts_on
  ) then
    raise exception 'This staff member already has a pending or approved leave request overlapping these dates.';
  end if;

  return new;
end;
$fn$;

revoke all on function public.prevent_overlapping_staff_leave() from public, anon, authenticated;

drop trigger if exists staff_leave_overlap_guard on public.staff_leave_requests;
create trigger staff_leave_overlap_guard
before insert or update of school_id, profile_id, starts_on, ends_on, status
on public.staff_leave_requests
for each row execute function public.prevent_overlapping_staff_leave();
