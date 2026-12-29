-- Consolidate equivalent permissive RLS policies by table, command and role set.
-- This migration only combines same-command policies using their existing OR semantics.
do $$
declare g record; p record; v_roles text; v_using text; v_check text; v_policy text; v_name text;
begin
  for g in select pol.polrelid,pol.polcmd,pol.polroles,ns.nspname schema_name,cl.relname table_name
    from pg_policy pol join pg_class cl on cl.oid=pol.polrelid join pg_namespace ns on ns.oid=cl.relnamespace
    where ns.nspname='public' and pol.polpermissive
    group by pol.polrelid,pol.polcmd,pol.polroles,ns.nspname,cl.relname having count(*)>1
  loop
    select string_agg(case when r.rolname='public' then 'PUBLIC' else quote_ident(r.rolname) end,', ' order by r.rolname)
      into v_roles from unnest(g.polroles) role_oid join pg_roles r on r.oid=role_oid;
    select case when bool_or(pol.polqual is null) then null else string_agg('('||pg_get_expr(pol.polqual,pol.polrelid)||')',' OR ' order by pol.polname) end,
      case when bool_or(pol.polwithcheck is null) then null else string_agg('('||pg_get_expr(pol.polwithcheck,pol.polrelid)||')',' OR ' order by pol.polname) end
      into v_using,v_check from pg_policy pol where pol.polrelid=g.polrelid and pol.polcmd=g.polcmd and pol.polroles=g.polroles and pol.polpermissive;
    for p in select pol.polname from pg_policy pol where pol.polrelid=g.polrelid and pol.polcmd=g.polcmd and pol.polroles=g.polroles and pol.polpermissive
    loop execute format('DROP POLICY %I ON %I.%I',p.polname,g.schema_name,g.table_name); end loop;
    v_name := 'consolidated_'||substr(md5(g.schema_name||'.'||g.table_name||':'||g.polcmd::text||':'||g.polroles::text),1,16);
    v_policy := format('CREATE POLICY %I ON %I.%I AS PERMISSIVE FOR %s TO %s%s%s',v_name,g.schema_name,g.table_name,
      case g.polcmd when '*' then 'ALL' when 'r' then 'SELECT' when 'a' then 'INSERT' when 'w' then 'UPDATE' when 'd' then 'DELETE' end,
      v_roles,case when v_using is not null then format(' USING (%s)',v_using) else '' end,
      case when v_check is not null then format(' WITH CHECK (%s)',v_check) else '' end);
    execute v_policy;
  end loop;
end $$;