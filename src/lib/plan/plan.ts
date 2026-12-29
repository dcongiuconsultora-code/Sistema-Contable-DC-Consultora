import planModelo from "./plan-modelo.json";

export interface Cuenta {
  codigo: string;
  nombre: string;
  imputable: boolean;
  tipo: string;
  rubro: string;
  /** Lado en que la cuenta tiene su saldo normal (las regularizadoras van al revés de su rubro). */
  naturaleza: "Deudora" | "Acreedora";
}

/** Plan de cuentas modelo de la consultora (datos/plan-de-cuentas-modelo.csv). */
export const PLAN_MODELO = planModelo as Cuenta[];

const POR_CODIGO = new Map(PLAN_MODELO.map((c) => [c.codigo, c]));

export function cuenta(codigo: string): Cuenta {
  const c = POR_CODIGO.get(codigo);
  if (!c) throw new Error(`La cuenta ${codigo} no está en el plan de cuentas.`);
  return c;
}

export function nombreCuenta(codigo: string) {
  return POR_CODIGO.get(codigo)?.nombre ?? codigo;
}

const CLASE: Record<string, string> = {
  ACTIVO: "activo",
  PASIVO: "pasivo",
  PATRIMONIO_NETO: "patrimonio",
  RESULTADO_POSITIVO: "ingreso",
  RESULTADO_NEGATIVO: "gasto",
};

/** "5.3.01.005 Honorarios profesionales (gasto)": para elegir la cuenta sin confundir dos del mismo nombre. */
export function etiquetaCuenta(c: Pick<Cuenta, "codigo" | "nombre" | "tipo">) {
  const clase = CLASE[c.tipo];
  return `${c.codigo} ${c.nombre}${clase ? ` (${clase})` : ""}`;
}

/** Aviso cuando la cuenta elegida va al revés del movimiento (un pago contra un ingreso, un cobro contra un gasto). */
export function avisoImputacion(
  codigo: string | undefined,
  entraPlata: boolean,
) {
  if (!codigo) return null;
  const c = POR_CODIGO.get(codigo);
  if (!c) return null;
  if (!entraPlata && c.tipo === "RESULTADO_POSITIVO")
    return `Ojo: ${c.codigo} ${c.nombre} es una cuenta de INGRESOS y este movimiento es un pago. Si es un gasto, elegí la cuenta de gastos (las que empiezan con 5).`;
  if (entraPlata && c.tipo === "RESULTADO_NEGATIVO")
    return `Ojo: ${c.codigo} ${c.nombre} es una cuenta de GASTOS y este movimiento es un cobro. Si es un ingreso, elegí la cuenta de ingresos (las que empiezan con 4).`;
  return null;
}
