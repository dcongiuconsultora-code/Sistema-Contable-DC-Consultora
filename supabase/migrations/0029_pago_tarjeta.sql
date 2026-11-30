-- Pago del resumen de la tarjeta de crédito como tipo de movimiento (cancela Tarjetas de crédito a
-- pagar; intereses, IVA y cargos se separan en el desglose).
alter table public.movimientos drop constraint if exists movimientos_tipo_check;
alter table public.movimientos add constraint movimientos_tipo_check
  check (tipo in ('cobro', 'pago_proveedor', 'sueldo', 'honorarios', 'gasto', 'impuesto', 'socios', 'prestamo', 'tarjeta'));
