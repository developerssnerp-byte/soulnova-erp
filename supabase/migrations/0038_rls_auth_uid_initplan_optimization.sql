-- Cache auth.uid() once per statement in the remaining RLS policies.
-- This changes evaluation cost only; policy predicates and access scope remain identical.
do $$
declare
  p record;
  v_using text;
  v_check text;
  v_roles text;
  v_command text;
  v_policy text;
begin
  for p in
    select pol.oid, pol.polname, pol.polrelid, pol.polcmd, pol.polpermissive,
           pol.polroles, pol.polqual, pol.polwithcheck,
           ns.nspname as schema_name, cls.relname as table_name
    from pg_policy pol
    join pg_class cls on cls.oid = pol.polrelid
    join pg_namespace ns on ns.oid = cls.relnamespace
    where ns.nspname = 'public'
      and (
        (pol.polqual is not null
          and position('auth.uid()' in pg_get_expr(pol.polqual, pol.polrelid)) > 0
          and position('select auth.uid()' in lower(pg_get_expr(pol.polqual, pol.polrelid))) = 0)
        or
        (pol.polwithcheck is not null
          and position('auth.uid()' in pg_get_expr(pol.polwithcheck, pol.polrelid)) > 0
          and position('select auth.uid()' in lower(pg_get_expr(pol.polwithcheck, pol.polrelid))) = 0)
      )
    order by ns.nspname, cls.relname, pol.polname
  loop
    v_using := case when p.polqual is null then null
      else replace(pg_get_expr(p.polqual, p.polrelid), 'auth.uid()', '(select auth.uid())') end;
    v_check := case when p.polwithcheck is null then null
      else replace(pg_get_expr(p.polwithcheck, p.polrelid), 'auth.uid()', '(select auth.uid())') end;

    select string_agg(
      case when r.rolname = 'public' then 'PUBLIC' else quote_ident(r.rolname) end,
      ', ' order by r.rolname
    ) into v_roles
    from unnest(p.polroles) as role_oid
    join pg_roles r on r.oid = role_oid;

    v_command := case p.polcmd
      when '*' then 'ALL'
      when 'r' then 'SELECT'
      when 'a' then 'INSERT'
      when 'w' then 'UPDATE'
      when 'd' then 'DELETE'
    end;

    v_policy := format(
      'CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s%s%s',
      p.polname, p.schema_name, p.table_name,
      case when p.polpermissive then 'PERMISSIVE' else 'RESTRICTIVE' end,
      v_command, v_roles,
      case when v_using is not null then format(' USING (%s)', v_using) else '' end,
      case when v_check is not null then format(' WITH CHECK (%s)', v_check) else '' end
    );

    execute format('DROP POLICY %I ON %I.%I', p.polname, p.schema_name, p.table_name);
    execute v_policy;
  end loop;
end
$$;
