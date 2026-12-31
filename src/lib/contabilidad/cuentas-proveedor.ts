// Cuenta de gasto de cada proveedor: sus facturas de compra se registran contra esa cuenta en lugar
// de "Compras de mercaderías", así los egresos aparecen en su rubro (administración,
// comercialización) en las sumas y saldos, los mayores y el estado de resultados.
import type { Comprobante } from "@/lib/arca/tipos";
import type { Movimiento } from "@/lib/movimientos/tipos";

/** CUIT del proveedor → cuenta del plan. */
export type CuentasProveedor = Record<string, string>;

/** [patrón del nombre, cuenta]: sugerencias por el nombre del proveedor. */
const POR_NOMBRE: [RegExp, string][] = [
  [/\bCONSEJO PROFESIONAL\b|\bC\.?P\.?C\.?E\b/i, "5.3.01.028"],
  [
    /\b(EDESA|EDET|EJESA|EDEMSA|EDENOR|EDESUR|EPEC|ENERGIA|ELECTRICIDAD|ELECTRIC)\b/i,
    "5.3.01.009",
  ],
  [
    /\b(GASNOR|GAS DEL NORTE|NATURGY|CAMUZZI|METROGAS|LITORAL GAS|GAS NATURAL|ECOGAS)\b/i,
    "5.3.01.010",
  ],
  [/\bAGUAS?\b/i, "5.3.01.011"],
  [
    /\b(TELECOM|PERSONAL|MOVISTAR|TELEFONICA|CLARO|AMX|FIBERTEL|TELECENTRO|INTERNET)\b/i,
    "5.3.01.012",
  ],
  [
    /\b(YPF|SHELL|AXION|PUMA ENERGY|PETROBRAS|COMBUSTIBLES?|ESTACION(ES)? DE SERVICIOS?|SERVICENTRO|GNC)\b/i,
    "5.3.01.018",
  ],
  [
    /\b(SEGUROS?|ASEGURADORA|LA SEGUNDA|SANCOR|FEDERACION PATRONAL|LA CAJA|MAPFRE|RIVADAVIA|MERCANTIL ANDINA|SAN CRISTOBAL|ZURICH|ALLIANZ|PREVENCION ART|ART)\b/i,
    "5.3.01.015",
  ],
  [/\b(GOOGLE|MICROSOFT|ADOBE|SOFTWARE|SISTEMAS)\b/i, "5.3.01.014"],
  [/\b(INMOBILIARIA|ALQUILER(ES)?)\b/i, "5.3.01.007"],
  [
    /\b(ANDREANI|OCA|CORREO ARGENTINO|TRANSPORTE|LOGISTICA|FLETES?)\b/i,
    "5.2.01.005",
  ],
  [/\b(PUBLICIDAD|FACEBOOK|META PLATFORMS)\b/i, "5.2.01.004"],
  [/\b(LIMPIEZA)\b/i, "5.3.01.017"],
  [/\b(LIBRERIA|PAPELERA)\b/i, "5.3.01.013"],
  // Las comisiones del banco ya las registra el resumen bancario: la factura no se contabiliza.
  [/\b(BANCO|BBVA|SANTANDER|GALICIA|MACRO|BCO)\b/i, "banco"],
];

/**
 * Cuenta que se le sugiere a un proveedor: honorarios si se le pagaron honorarios; si no, por el
 * nombre. null si no hay nada que sugerir (queda en Compras de mercaderías).
 */
export function sugerirCuenta(
  cuit: string,
  nombre: string,
  movimientos: Movimiento[],
): string | null {
  if (
    movimientos.some(
      (m) => m.tipo === "honorarios" && m.cuitContraparte === cuit,
    )
  )
    return "5.3.01.005";
  const n = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
  return POR_NOMBRE.find(([re]) => re.test(n))?.[1] ?? null;
}

export interface ProveedorCompras {
  cuit: string;
  nombre: string;
  facturas: number;
  neto: number;
  cuenta: string | null;
  /** La cuenta no se asignó a mano: sale de los pagos de honorarios. */
  automatica: boolean;
  sugerida: string | null;
}

/** Proveedores de las compras con lo que se les compró y su cuenta (la asignada o la sugerida). */
export function proveedoresDeCompras(
  compras: Comprobante[],
  asignadas: CuentasProveedor,
  movimientos: Movimiento[],
  /** Proveedores de la unidad que fabrica: si no hay otra sugerencia, materia prima. */
  materiaPrima: Set<string> = new Set(),
): ProveedorCompras[] {
  // Acá "cuenta" es la elegida (o la de honorarios); lo reconocido por el nombre va como sugerencia.
  const efectivas = cuentasEfectivas(asignadas, movimientos);
  const porCuit = new Map<string, ProveedorCompras>();
  for (const c of compras) {
    if (c.cuitContraparte.length !== 11) continue;
    const p = porCuit.get(c.cuitContraparte) ?? {
      cuit: c.cuitContraparte,
      nombre: c.contraparte,
      facturas: 0,
      neto: 0,
      cuenta: efectivas[c.cuitContraparte] ?? null,
      automatica:
        !asignadas[c.cuitContraparte] && !!efectivas[c.cuitContraparte],
      sugerida: null,
    };
    p.facturas += 1;
    p.neto =
      Math.round((p.neto + c.netoGravado + c.noGravado + c.exento) * 100) / 100;
    if (!p.nombre && c.contraparte) p.nombre = c.contraparte;
    porCuit.set(c.cuitContraparte, p);
  }
  for (const p of porCuit.values())
    p.sugerida =
      sugerirCuenta(p.cuit, p.nombre, movimientos) ??
      (materiaPrima.has(p.cuit) ? COMPRAS_MATERIA_PRIMA : null);
  return [...porCuit.values()].sort((a, b) => b.neto - a.neto);
}

export const CUENTA_HONORARIOS = "5.3.01.005";
export const COMPRAS_MATERIA_PRIMA = "5.1.01.005";
export const HONORARIOS_A_PAGAR = "2.1.07.006";

/**
 * La cuenta con que se registra cada proveedor: la asignada; si no tiene y se le pagaron
 * honorarios, Honorarios profesionales (así su factura y su pago usan Honorarios a pagar).
 */
export function cuentasEfectivas(
  asignadas: CuentasProveedor,
  movimientos: Movimiento[],
  /**
   * Para reconocer por el nombre a los bancos (su factura ya está en el resumen bancario) y a los
   * gastos y servicios (seguros, Consejo Profesional...), aunque no se les haya asignado cuenta.
   */
  compras: Comprobante[] = [],
): CuentasProveedor {
  const r: CuentasProveedor = {};
  for (const c of compras) {
    if (c.cuitContraparte.length !== 11 || c.cuitContraparte in r) continue;
    const sugerida = sugerirCuenta(c.cuitContraparte, c.contraparte, []);
    if (sugerida) r[c.cuitContraparte] = sugerida;
  }
  for (const m of movimientos)
    if (m.tipo === "honorarios" && m.cuitContraparte.length === 11)
      r[m.cuitContraparte] = CUENTA_HONORARIOS;
  return { ...r, ...asignadas };
}

/** Contra qué deuda va la factura (y su pago): los honorarios, Honorarios a pagar. */
export function deudaDe(cuentaGasto: string | undefined) {
  return cuentaGasto === CUENTA_HONORARIOS
    ? HONORARIOS_A_PAGAR
    : cuentaGasto === HONORARIOS_DIRECTORES
      ? DIRECTORES_A_PAGAR
      : esGasto(cuentaGasto)
        ? ACREEDORES_VARIOS
        : null;
}

/** Gastos y servicios (luz, seguros, Consejo Profesional...): no son compras de mercadería. */
function esGasto(cuenta: string | undefined) {
  return !!cuenta && /^5\.[2345]\./.test(cuenta);
}

/** Certificación del balance y legalizaciones del Consejo Profesional. */
export const CUENTA_CERTIFICACIONES = "5.3.01.028";
/** Deuda con los que facturan gastos y servicios (no son proveedores de mercadería). */
export const ACREEDORES_VARIOS = "2.1.01.006";
/** La factura ya está registrada por el resumen del banco (comisiones e IVA): no se contabiliza. */
export const YA_EN_BANCO = "banco";

export function textoCuenta(codigo: string, nombre: (c: string) => string) {
  return codigo === YA_EN_BANCO
    ? "banco · Ya registrado desde el banco (la factura no se contabiliza)"
    : `${codigo} ${nombre(codigo)}`;
}

/** En qué lista va cada uno que factura: proveedores, honorarios, gastos y servicios o ninguna. */
export function grupoDe(
  cuenta: string | undefined,
): "proveedor" | "honorarios" | "gastos" | "banco" {
  if (cuenta === YA_EN_BANCO) return "banco";
  if (esHonorario(cuenta)) return "honorarios";
  if (esGasto(cuenta)) return "gastos";
  return "proveedor";
}

/** Honorarios de directores (socios que cobran honorarios por su función). */
export const HONORARIOS_DIRECTORES = "5.3.01.006";
export const DIRECTORES_A_PAGAR = "2.1.06.002";

/** Proveedores que en realidad son honorarios (profesionales o de directores): no van en Proveedores. */
export function esHonorario(cuentaGasto: string | undefined) {
  return (
    cuentaGasto === CUENTA_HONORARIOS || cuentaGasto === HONORARIOS_DIRECTORES
  );
}
