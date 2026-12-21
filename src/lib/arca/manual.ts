// Comprobantes cargados a mano (por ejemplo, una venta que todavía no está en Mis Comprobantes):
// quedan igual que los que vienen de ARCA, con el signo de las notas de crédito.
import type { Alicuota, Comprobante, Operacion } from "./tipos";
import { interpretarTipo } from "./tipos-comprobante";

export interface DatosManuales {
  fecha: string;
  tipoCodigo: number;
  puntoVenta: number;
  numero: number;
  cuit: string;
  nombre: string;
  neto21: number;
  neto105: number;
  neto27: number;
  noGravado: number;
  exento: number;
  otrosTributos: number;
  /** Para facturas C (o ticket sin IVA discriminado): el total. */
  totalSinIva: number;
}

/** Tipos que se pueden cargar a mano: [código, nombre]. */
export const TIPOS_MANUALES: [number, string][] = [
  [1, "Factura A"],
  [2, "Nota de Débito A"],
  [3, "Nota de Crédito A"],
  [6, "Factura B"],
  [7, "Nota de Débito B"],
  [8, "Nota de Crédito B"],
  [11, "Factura C"],
  [12, "Nota de Débito C"],
  [13, "Nota de Crédito C"],
  [81, "Tique Factura A"],
  [82, "Tique Factura B"],
  [83, "Tique"],
];

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Si el comprobante lleva el IVA aparte. Las ventas A y B sí (débito fiscal); en las compras solo
 * las A y M dan crédito fiscal (como en Mis Comprobantes recibidos). La C y el tique no lo llevan.
 */
export function discriminaIva(tipoCodigo: number, operacion: Operacion) {
  const t = interpretarTipo(tipoCodigo);
  if (!t || t.letra === "C" || t.letra === "") return false;
  return operacion === "ventas" || t.letra === "A" || t.letra === "M";
}

export function totalManual(d: DatosManuales, operacion: Operacion) {
  if (!discriminaIva(d.tipoCodigo, operacion))
    return r2(d.totalSinIva + d.otrosTributos);
  return r2(
    d.neto21 * 1.21 +
      d.neto105 * 1.105 +
      d.neto27 * 1.27 +
      d.noGravado +
      d.exento +
      d.otrosTributos,
  );
}

export function erroresManual(
  d: DatosManuales,
  operacion: Operacion,
): string[] {
  const e: string[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha)) e.push("Falta la fecha.");
  if (!interpretarTipo(d.tipoCodigo)) e.push("Elegí el tipo de comprobante.");
  if (!(d.puntoVenta > 0)) e.push("Falta el punto de venta.");
  if (!(d.numero > 0)) e.push("Falta el número.");
  if (d.cuit && d.cuit.length !== 11)
    e.push("El CUIT tiene que tener 11 dígitos.");
  if (!(totalManual(d, operacion) > 0)) e.push("Cargá los importes.");
  if (operacion === "compras" && d.cuit.length !== 11)
    e.push("Falta el CUIT del proveedor.");
  return e;
}

export function comprobanteManual(
  d: DatosManuales,
  operacion: Operacion,
): Comprobante {
  const tipo = interpretarTipo(d.tipoCodigo)!;
  const signo = tipo.clase === "nota_credito" ? -1 : 1;
  const s = (n: number) => r2(n * signo);
  const conIva = discriminaIva(d.tipoCodigo, operacion);
  const alicuotas: Alicuota[] = conIva
    ? (
        [
          [21, d.neto21],
          [10.5, d.neto105],
          [27, d.neto27],
        ] as const
      )
        .filter(([, neto]) => neto)
        .map(([tasa, neto]) => ({
          tasa,
          neto: s(neto),
          iva: s((neto * tasa) / 100),
        }))
    : [];
  return {
    fila: 0,
    fecha: d.fecha,
    periodo: d.fecha.slice(0, 7),
    tipoCodigo: tipo.codigo,
    tipoNombre: tipo.nombre,
    letra: tipo.letra,
    clase: tipo.clase,
    puntoVenta: d.puntoVenta,
    numeroDesde: d.numero,
    numeroHasta: d.numero,
    cae: "",
    cuitContraparte: d.cuit,
    contraparte: d.nombre.trim() || (d.cuit ? "" : "Consumidor final"),
    moneda: "PES",
    tipoCambio: 1,
    alicuotas,
    netoGravado: r2(alicuotas.reduce((t, a) => t + a.neto, 0)),
    noGravado: conIva ? s(d.noGravado) : s(d.totalSinIva),
    exento: conIva ? s(d.exento) : 0,
    otrosTributos: s(d.otrosTributos),
    iva: r2(alicuotas.reduce((t, a) => t + a.iva, 0)),
    total: s(totalManual(d, operacion)),
    computaIva: conIva,
    advertencias: ["Cargado a mano"],
  };
}
