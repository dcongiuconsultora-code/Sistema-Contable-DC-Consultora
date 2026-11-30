-- Velocidad: las políticas de seguridad llamaban a puede_ver() / es_estudio() fila por fila
-- (con 13.000 movimientos de banco, cada página tardaba ~1,5 s). Ahora el permiso se calcula
-- una sola vez por consulta: las empresas que el usuario puede ver se obtienen una vez y se
-- compara contra esa lista. Lo que cada usuario puede ver no cambia.

create or replace function public.mis_empresas()
returns setof uuid
language sql
stable
security definer
set search_path to ''
as $$
  select e.id from public.empresas e where public.es_estudio()
  union
  select m.empresa_id from public.miembros m where m.usuario_id = auth.uid();
$$;

grant execute on function public.mis_empresas() to authenticated;

do $$
declare
  p record;
  usando text;
  chequeo text;
  sentencia text;
begin
  for p in
    select tablename, policyname, cmd, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') ~ '(puede_ver|es_estudio)\(' or coalesce(with_check, '') ~ '(puede_ver|es_estudio)\(')
  loop
    usando := p.qual;
    chequeo := p.with_check;
    -- Primero es_estudio() (una vez por consulta), después puede_ver(x) → x en mis empresas.
    usando := regexp_replace(usando, '(public\.)?es_estudio\(\)', '(select public.es_estudio())', 'g');
    chequeo := regexp_replace(chequeo, '(public\.)?es_estudio\(\)', '(select public.es_estudio())', 'g');
    usando := regexp_replace(usando, '(public\.)?puede_ver\((\w+)\)', '(\2 in (select public.mis_empresas()))', 'g');
    chequeo := regexp_replace(chequeo, '(public\.)?puede_ver\((\w+)\)', '(\2 in (select public.mis_empresas()))', 'g');
    sentencia := format('alter policy %I on public.%I', p.policyname, p.tablename);
    if usando is not null then sentencia := sentencia || format(' using (%s)', usando); end if;
    if chequeo is not null then sentencia := sentencia || format(' with check (%s)', chequeo); end if;
    execute sentencia;
  end loop;
end $$;

create index if not exists movimientos_bancarios_empresa_orden_idx
  on public.movimientos_bancarios (empresa_id, orden);
