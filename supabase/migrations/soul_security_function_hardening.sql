-- Restrict tenant helper RPC exposure while retaining their use inside RLS policies.
revoke all on function public.current_soul_role() from public, anon, authenticated;
revoke all on function public.current_soul_school() from public, anon, authenticated;
grant execute on function public.current_soul_role() to authenticated;
grant execute on function public.current_soul_school() to authenticated;

-- Event-trigger functions are database-internal and must never be callable through the Data API.
revoke all on function public.rls_auto_enable() from public, anon, authenticated;

-- Evaluate the auth identity once per statement instead of once per row.
drop policy if exists "profiles_read_scope" on public.profiles;
create policy "profiles_read_scope" on public.profiles
for select to authenticated
using (
  id = (select auth.uid())
  or public.current_soul_role() = 'super_admin'
  or (school_id = public.current_soul_school() and public.current_soul_role() in ('school_admin','principal','hr_manager'))
);
