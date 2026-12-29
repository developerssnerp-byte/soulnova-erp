-- Atomically change the current academic year within the authenticated school.
create or replace function public.set_current_academic_year(p_academic_year_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare school_scope uuid;
begin
  if public.current_soul_role() not in ('school_admin','principal') then
    raise exception 'Only school administrators and principals can change the current academic year';
  end if;
  school_scope := public.current_soul_school();
  if school_scope is null then
    raise exception 'No school is assigned to this account';
  end if;
  if not exists (
    select 1 from public.academic_years
    where id = p_academic_year_id and school_id = school_scope
  ) then
    raise exception 'Academic year not found in your school';
  end if;
  update public.academic_years
  set is_current = false, updated_at = now()
  where school_id = school_scope and is_current;
  update public.academic_years
  set is_current = true, updated_at = now()
  where id = p_academic_year_id and school_id = school_scope;
end;
$$;
revoke all on function public.set_current_academic_year(uuid) from public;
grant execute on function public.set_current_academic_year(uuid) to authenticated;
