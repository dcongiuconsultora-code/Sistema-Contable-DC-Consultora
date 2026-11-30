-- Consultas del estudio al cliente sobre movimientos del banco que no se sabe qué son: el
-- estudio las marca en la conciliación y el cliente las contesta desde su Inicio.
create table public.consultas_banco (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  clave text not null,
  fecha date not null,
  descripcion text not null default '',
  importe numeric not null default 0,
  cuenta text not null default '',
  pregunta text not null default '',
  respuesta text not null default '',
  respondida_en timestamptz,
  creado_en timestamptz not null default now(),
  unique (empresa_id, clave)
);
alter table public.consultas_banco enable row level security;
create policy "ver" on public.consultas_banco for select using (empresa_id in (select public.mis_empresas()));
create policy "responder" on public.consultas_banco for update using (empresa_id in (select public.mis_empresas())) with check (empresa_id in (select public.mis_empresas()));
create policy "estudio administra" on public.consultas_banco for all using ((select public.es_estudio())) with check ((select public.es_estudio()));
