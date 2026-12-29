-- Add leading-column indexes for every public foreign key currently lacking one.
do $$
declare f record; v_cols text; v_name text;
begin
  for f in select c.conrelid,c.conname,c.conkey,ns.nspname schema_name,cl.relname table_name
    from pg_constraint c join pg_class cl on cl.oid=c.conrelid join pg_namespace ns on ns.oid=cl.relnamespace
    where c.contype='f' and ns.nspname='public'
      and not exists(select 1 from pg_index i where i.indrelid=c.conrelid and i.indisvalid and i.indisready
        and i.indnkeyatts>=cardinality(c.conkey)
        and (select array_agg(k.attnum order by k.ordinality) from unnest(i.indkey) with ordinality k(attnum,ordinality)
          where k.ordinality<=cardinality(c.conkey))=c.conkey)
    order by ns.nspname,cl.relname,c.conname
  loop
    select string_agg(quote_ident(a.attname),', ' order by k.ordinality) into v_cols
      from unnest(f.conkey) with ordinality k(attnum,ordinality)
      join pg_attribute a on a.attrelid=f.conrelid and a.attnum=k.attnum;
    v_name := 'fk_'||substr(md5(f.schema_name||'.'||f.table_name||':'||f.conname),1,20);
    execute format('CREATE INDEX IF NOT EXISTS %I ON %I.%I (%s)',v_name,f.schema_name,f.table_name,v_cols);
  end loop;
end $$;