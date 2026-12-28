-- Keep tenant-scope SECURITY DEFINER helpers outside the exposed public API schema.
-- RLS policies retain their function dependencies by object identity after SET SCHEMA.
create schema if not exists private authorization postgres;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

alter function public.current_soul_role() set schema private;
alter function public.current_soul_school() set schema private;

-- These helpers remain executable by authenticated sessions because existing RLS
-- policies call them. Moving them out of public prevents direct PostgREST RPC exposure.
revoke all on function private.current_soul_role() from public, anon;
revoke all on function private.current_soul_school() from public, anon;
grant execute on function private.current_soul_role() to authenticated, service_role;
grant execute on function private.current_soul_school() to authenticated, service_role;

alter function private.current_soul_role() set search_path = '';
alter function private.current_soul_school() set search_path = '';
