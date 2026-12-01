// Movimientos que carga el cliente: cobros, pagos, sueldos, honorarios, gastos, impuestos y
// movimientos con los socios. Las cuentas son las del plan modelo.

export type TipoMovimiento =
  | "cobro"
  | "pago_proveedor"
  | "sueldo"
  | "honorarios"
  | "gasto"
  | "impuesto"
  | "socios"
  | "prestamo"
  | "tarjeta";

export type EstadoMovimiento = "enviado" | "aprobado" | "observado";

export interface MedioPago {
  id: string;
  nombre: string;
  /** Cuenta del medio cuando entra plata (cobro). */
  cuentaEntrada: string;
  /** Cuenta del medio cuando sale plata (pago). */
  cuentaSalida: string;
  /** Movimientos que tienen que aparecer en el resumen del banco. */
  bancario: boolean;
}

export const MEDIOS: MedioPago[] = [
  {
    id: "efectivo",
    nombre: "Efectivo",
    cuentaEntrada: "1.1.01.001",
    cuentaSalida: "1.1.01.001",
    bancario: false,
  },
  {
    id: "banco_cc",
    nombre: "Transferencia / débito - cuenta corriente",
    cuentaEntrada: "1.1.01.006",
    cuentaSalida: "1.1.01.006",
    bancario: true,
  },
  {
    id: "banco_ca",
    nombre: "Transferencia / débito - caja de ahorro",
    cuentaEntrada: "1.1.01.007",
    cuentaSalida: "1.1.01.007",
    bancario: true,
  },
  {
    id: "mercadopago",
    nombre: "Mercado Pago u otra billetera",
    cuentaEntrada: "1.1.01.009",
    cuentaSalida: "1.1.01.009",
    bancario: false,
  },
  {
    id: "cheque",
    nombre: "Cheque (recibido o emitido)",
    cuentaEntrada: "1.1.03.003",
    cuentaSalida: "2.1.01.003",
    bancario: false,
  },
  {
    id: "tarjeta",
    nombre: "Tarjeta (cobro con tarjeta / pago con tarjeta de crédito)",
    cuentaEntrada: "1.1.03.004",
    cuentaSalida: "2.1.01.004",
    bancario: false,
  },
];

export function medio(id: string) {
  const m = MEDIOS.find((x) => x.id === id);
  if (!m) throw new Error(`Medio de pago desconocido: ${id}`);
  return m;
}

export const CATEGORIAS_GASTO: [string, string][] = [
  ["5.3.01.007", "Alquiler"],
  ["5.3.01.009", "Luz"],
  ["5.3.01.010", "Gas"],
  ["5.3.01.011", "Agua"],
  ["5.3.01.012", "Teléfono e internet"],
  ["5.3.01.014", "Software y suscripciones"],
  ["5.3.01.016", "Mantenimiento y reparaciones"],
  ["5.3.01.017", "Limpieza"],
  ["5.3.01.018", "Combustible, movilidad y viáticos"],
  ["5.3.01.013", "Librería y útiles"],
  ["5.3.01.015", "Seguros"],
  ["5.2.01.004", "Publicidad"],
  ["5.2.01.005", "Fletes"],
  ["5.3.01.024", "Gastos bancarios"],
  ["5.2.01.012", "Gastos comisiones Posnet"],
  ["5.3.01.027", "Otros gastos"],
];

/** Algunos conceptos comparten cuenta y se distinguen con un sufijo ("2.1.04.007:cm"). */
export const cuentaDeConcepto = (c: string) => c.split(":")[0];

export const IMPUESTOS: [string, string][] = [
  ["2.1.04.002", "IVA"],
  ["2.1.04.007", "Ingresos Brutos (contribuyente local)"],
  ["2.1.04.007:cm", "Ingresos Brutos - Convenio Multilateral"],
  ["2.1.04.005", "Impuesto a las Ganancias"],
  ["2.1.03.005", "Cargas sociales (F.931)"],
  ["2.1.04.012", "Autónomos / monotributo"],
  ["2.1.04.013", "Plan de pagos ARCA"],
  ["2.1.04.014", "Plan de pagos provincial"],
  ["2.1.04.010", "Tasas municipales"],
  ["1.1.04.017", "Impuesto a los débitos y créditos (ley 25.413)"],
  ["2.1.04.015", "Otro impuesto"],
];

export const CONCEPTOS_SUELDO: [string, string][] = [
  ["2.1.03.001", "Sueldo del mes"],
  ["2.1.03.002", "Aguinaldo (SAC)"],
  ["1.1.04.002", "Adelanto de sueldo"],
  ["2.1.03.010", "Liquidación final / indemnización"],
];

export const OPERACIONES_SOCIOS: [string, string, "entrada" | "salida"][] = [
  ["1.1.04.024", "Retiro de un socio", "salida"],
  ["3.1.01.003", "Aporte de un socio", "entrada"],
  ["2.1.02.004", "Préstamo de un socio", "entrada"],
];

/**
 * Operaciones con préstamos bancarios: [código, nombre, sentido, cuenta]. En la cuota se pueden
 * separar intereses, IVA y gastos (el resto es capital).
 */
export const OPERACIONES_PRESTAMO: [
  string,
  string,
  "entrada" | "salida",
  string,
][] = [
  ["cuota", "Cuota del préstamo", "salida", "2.1.02.002"],
  ["intereses", "Solo intereses del préstamo", "salida", "5.4.01.001"],
  [
    "gastos",
    "Gastos, comisiones o seguro del préstamo",
    "salida",
    "5.3.01.024",
  ],
  [
    "cancelacion",
    "Cancelación anticipada del préstamo",
    "salida",
    "2.1.02.002",
  ],
  [
    "acreditacion",
    "Acreditación del préstamo (lo deposita el banco)",
    "entrada",
    "2.1.02.002",
  ],
];

/**
 * Lo que trae el resumen de la tarjeta además de las compras: intereses, IVA, impuestos y cargos
 * (el resto cancela la deuda con la tarjeta).
 */
export const PARTES_TARJETA: [string, string][] = [
  ["5.4.01.001", "Intereses y punitorios"],
  ["1.1.04.004", "IVA"],
  ["5.3.01.024", "Comisiones, cargos y seguro"],
  ["5.3.01.027", "Impuestos y sellos"],
];

/** Lo que se puede separar del importe en una cuota de préstamo o un pago de tarjeta. */
export function partesSeparables(
  m: Pick<Movimiento, "tipo" | "cuenta">,
): [string, string][] | null {
  if (m.tipo === "prestamo" && m.cuenta === "cuota") return PARTES_CUOTA;
  if (m.tipo === "tarjeta") return PARTES_TARJETA;
  return null;
}

/** Partes de una cuota de préstamo que no son capital. */
export const PARTES_CUOTA: [string, string][] = [
  ["5.4.01.001", "Intereses"],
  ["1.1.04.004", "IVA sobre intereses"],
  ["5.3.01.015", "Seguro"],
  ["5.3.01.024", "Gastos y comisiones"],
  ["1.1.04.023", "Intereses e IVA a cargo de un socio"],
];

export interface RetencionSufrida {
  impuesto: "IVA" | "Ganancias" | "IIBB";
  jurisdiccion?: string;
  importe: number;
}

export interface Movimiento {
  id: string;
  tipo: TipoMovimiento;
  fecha: string; // AAAA-MM-DD
  /** Lo que entra o sale efectivamente por el medio de pago. */
  importe: number;
  medio: string; // id de MEDIOS
  /** Proveedor, cliente, empleado o profesional. */
  contraparte: string;
  cuitContraparte: string;
  /**
   * Para gastos, impuestos, sueldos y socios: la cuenta elegida de su lista.
   * Para pagos con factura: se usa Proveedores.
   */
  cuenta?: string;
  /** Cuenta bancaria o billetera de la empresa por la que entró o salió la plata. */
  cuentaBancaria?: string;
  /** Cuenta contable elegida a mano por quien carga o por el estudio: tiene prioridad. */
  imputacion?: string;
  /** Si el gasto u honorario tiene factura (que llega por ARCA o como ticket). */
  conFactura?: boolean;
  /** Retenciones que el cliente le hizo a la empresa al pagarle. Solo en cobros. */
  retenciones?: RetencionSufrida[];
  /** Período del sueldo o del impuesto (AAAA-MM). */
  periodo?: string;
  nota: string;
  estado: EstadoMovimiento;
  observacion?: string;
  /** "banco" si lo registró el estudio desde la conciliación bancaria; si no, lo cargó el cliente. */
  origen?: "cliente" | "banco";
  /** Unidad de negocio, en empresas que las tienen. */
  unidad?: string;
  /** Cuota de préstamo: intereses, IVA, seguro o gastos incluidos (el resto es capital). */
  desglose?: { cuenta: string; importe: number }[];
}

export const TIPOS: {
  id: TipoMovimiento;
  nombre: string;
  ayuda: string;
  entra: boolean;
}[] = [
  {
    id: "cobro",
    nombre: "Cobro de un cliente",
    ayuda: "Plata que te pagó un cliente",
    entra: true,
  },
  {
    id: "pago_proveedor",
    nombre: "Pago a un proveedor",
    ayuda: "Pago de facturas de compras",
    entra: false,
  },
  {
    id: "sueldo",
    nombre: "Pago de sueldo",
    ayuda: "Sueldos, aguinaldo, adelantos",
    entra: false,
  },
  {
    id: "honorarios",
    nombre: "Pago de honorarios",
    ayuda: "Contador, abogado, otros profesionales",
    entra: false,
  },
  {
    id: "gasto",
    nombre: "Gasto",
    ayuda: "Alquiler, servicios, combustible, etc.",
    entra: false,
  },
  {
    id: "impuesto",
    nombre: "Pago de impuestos",
    ayuda: "VEP, IIBB, F.931, planes de pago",
    entra: false,
  },
  {
    id: "socios",
    nombre: "Retiro o aporte de socios",
    ayuda: "Plata que sacan o ponen los dueños",
    entra: false,
  },
  {
    id: "prestamo",
    nombre: "Préstamo bancario",
    ayuda: "Cuota (capital, intereses, IVA) o acreditación del préstamo",
    entra: false,
  },
  {
    id: "tarjeta",
    nombre: "Pago de tarjeta de crédito",
    ayuda: "Resumen de Naranja, Visa, Mastercard, Cabal…",
    entra: false,
  },
];

/** Si el movimiento hace entrar plata al medio de pago. */
export function entraPlata(m: Pick<Movimiento, "tipo" | "cuenta">) {
  if (m.tipo === "cobro") return true;
  if (m.tipo === "socios")
    return OPERACIONES_SOCIOS.find(([c]) => c === m.cuenta)?.[2] === "entrada";
  if (m.tipo === "prestamo")
    return (
      OPERACIONES_PRESTAMO.find(([c]) => c === m.cuenta)?.[2] === "entrada"
    );
  return false;
}
