-- Cuenta de gasto de cada proveedor: sus facturas de ARCA se registran contra esa cuenta
-- (honorarios, luz, alquiler, combustible...) en lugar de "Compras de mercaderías".
create table public.cuentas_proveedor (
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  cuit text not null,
  cuenta text not null,
  actualizado_en timestamptz not null default now(),
  primary key (empresa_id, cuit)
);
alter table public.cuentas_proveedor enable row level security;
create policy "ver" on public.cuentas_proveedor for select using (empresa_id in (select public.mis_empresas()));
create policy "estudio administra" on public.cuentas_proveedor for all using ((select public.es_estudio())) with check ((select public.es_estudio()));
