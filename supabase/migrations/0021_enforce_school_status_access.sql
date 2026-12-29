-- Suspended or closed schools must lose school-scoped access immediately.
create or replace function public.current_soul_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  left join public.schools s on s.id = p.school_id
  where p.id = auth.uid()
    and p.account_status = 'active'
    and (p.role = 'super_admin' or s.school_status = 'Active')
$$;

create or replace function public.current_soul_school()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.school_id
  from public.profiles p
  join public.schools s on s.id = p.school_id
  where p.id = auth.uid()
    and p.account_status = 'active'
    and s.school_status = 'Active'
$$;

grant execute on function public.current_soul_role() to authenticated;
grant execute on function public.current_soul_school() to authenticated;
