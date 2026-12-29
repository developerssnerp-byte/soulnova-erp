-- Split permissive FOR ALL policies into equivalent command-specific policies,
-- then consolidate overlapping policies. This preserves access predicates while avoiding
-- duplicate policy evaluation for SELECT/INSERT/UPDATE/DELETE.
do $$
declare
  p record;
  v_using text;
  v_check text;
  v_roles text;
  v_name text;
  v_sql text;
  g record;
begin
  for p in
    select pol.polrelid,pol.polname,pol.polroles,pol.polqual,pol.polwithcheck,
           ns.nspname schema_name,cl.relname table_name
    from pg_policy pol join pg_class cl on cl.oid=pol.polrelid
    join pg_namespace ns on ns.oid=cl.relnamespace
    where ns.nspname='public' and pol.polpermissive and pol.polcmd='*'
      and exists(select 1 from pg_policy sel where sel.polrelid=pol.polrelid and sel.polcmd='r'
        and sel.polroles=pol.polroles and sel.polpermissive)
    order by ns.nspname,cl.relname,pol.polname
  loop
    select string_agg(case when r.rolname='public' then 'PUBLIC' else quote_ident(r.rolname) end,', ' order by r.rolname)
      into v_roles from unnest(p.polroles) role_oid join pg_roles r on r.oid=role_oid;
    v_using := case when p.polqual is null then null else pg_get_expr(p.polqual,p.polrelid) end;
    v_check := case when p.polwithcheck is null then v_using else pg_get_expr(p.polwithcheck,p.polrelid) end;
    v_name := 'split_'||substr(md5(p.schema_name||'.'||p.table_name||':'||p.polname),1,14);

    execute format('DROP POLICY %I ON %I.%I',p.polname,p.schema_name,p.table_name);

    v_sql := format('CREATE POLICY %I_sel ON %I.%I AS PERMISSIVE FOR SELECT TO %s%s',
      v_name,p.schema_name,p.table_name,v_roles,
      case when v_using is not null then format(' USING (%s)',v_using) else '' end);
    execute v_sql;

    v_sql := format('CREATE POLICY %I_ins ON %I.%I AS PERMISSIVE FOR INSERT TO %s%s',
      v_name,p.schema_name,p.table_name,v_roles,
      case when v_check is not null then format(' WITH CHECK (%s)',v_check) else '' end);
    execute v_sql;

    v_sql := format('CREATE POLICY %I_upd ON %I.%I AS PERMISSIVE FOR UPDATE TO %s%s%s',
      v_name,p.schema_name,p.table_name,v_roles,
      case when v_using is not null then format(' USING (%s)',v_using) else '' end,
      case when v_check is not null then format(' WITH CHECK (%s)',v_check) else '' end);
    execute v_sql;

    v_sql := format('CREATE POLICY %I_del ON %I.%I AS PERMISSIVE FOR DELETE TO %s%s',
      v_name,p.schema_name,p.table_name,v_roles,
      case when v_using is not null then format(' USING (%s)',v_using) else '' end);
    execute v_sql;
  end loop;

  for g in
    select pol.polrelid,pol.polcmd,pol.polroles,ns.nspname schema_name,cl.relname table_name
    from pg_policy pol join pg_class cl on cl.oid=pol.polrelid
    join pg_namespace ns on ns.oid=cl.relnamespace
    where ns.nspname='public' and pol.polpermissive
    group by pol.polrelid,pol.polcmd,pol.polroles,ns.nspname,cl.relname
    having count(*)>1
  loop
    select string_agg(case when r.rolname='public' then 'PUBLIC' else quote_ident(r.rolname) end,', ' order by r.rolname)
      into v_roles from unnest(g.polroles) role_oid join pg_roles r on r.oid=role_oid;

    select
      case when bool_or(pol.polqual is null) then null
           else string_agg('('||pg_get_expr(pol.polqual,pol.polrelid)||')',' OR ' order by pol.polname) end,
      case
        when g.polcmd='w' and bool_or(coalesce(pol.polwithcheck,pol.polqual) is null) then null
        when g.polcmd='a' and bool_or(pol.polwithcheck is null) then null
        when g.polcmd='w' then string_agg('('||pg_get_expr(coalesce(pol.polwithcheck,pol.polqual),pol.polrelid)||')',' OR ' order by pol.polname)
        when g.polcmd='a' then string_agg('('||pg_get_expr(pol.polwithcheck,pol.polrelid)||')',' OR ' order by pol.polname)
        else null
      end
      into v_using,v_check
      from pg_policy pol
      where pol.polrelid=g.polrelid and pol.polcmd=g.polcmd
        and pol.polroles=g.polroles and pol.polpermissive;

    for p in select pol.polname from pg_policy pol
      where pol.polrelid=g.polrelid and pol.polcmd=g.polcmd
        and pol.polroles=g.polroles and pol.polpermissive
    loop
      execute format('DROP POLICY %I ON %I.%I',p.polname,g.schema_name,g.table_name);
    end loop;

    v_name := 'consolidated_'||substr(md5(g.schema_name||'.'||g.table_name||':'||g.polcmd::text||':'||g.polroles::text),1,16);
    v_sql := format('CREATE POLICY %I ON %I.%I AS PERMISSIVE FOR %s TO %s%s%s',
      v_name,g.schema_name,g.table_name,
      case g.polcmd when '*' then 'ALL' when 'r' then 'SELECT' when 'a' then 'INSERT' when 'w' then 'UPDATE' when 'd' then 'DELETE' end,
      v_roles,
      case when v_using is not null then format(' USING (%s)',v_using) else '' end,
      case when v_check is not null then format(' WITH CHECK (%s)',v_check) else '' end);
    execute v_sql;
  end loop;
end
$$;