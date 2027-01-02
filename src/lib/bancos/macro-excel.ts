// "Últimos movimientos" de Banco Macro (home banking → Excel .xls). Sirve para adelantar la
// conciliación mientras el banco no emite el resumen: se guarda como provisorio y, cuando llega el
// resumen en PDF de esas fechas, manda el PDF (ver consolidar).
import type { Celda } from "@/lib/arca/tipos";
import type {
  CuentaBancaria,
  MovimientoBancario,
  ResumenBancario,
} from "./tipos";

const texto = (c: Celda | undefined) =>
  String(c ?? "")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/** Fecha de Excel (número de serie) o "dd/mm/aaaa" → "aaaa-mm-dd". */
function fecha(c: Celda | undefined): string | null {
  if (typeof c === "number" && c > 20000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(c) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  if (c instanceof Date) return c.toISOString().slice(0, 10);
  const m = texto(c).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function numero(c: Celda | undefined): number | null {
  if (typeof c === "number") return c;
  const t = texto(c).replace(/[$\s]/g, "");
  if (!t) return null;
  const n = Number(
    t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t,
  );
  return Number.isFinite(n) ? n : null;
}

/** "312300012345678" → "3-123-0001234567-8", como figura en el resumen en PDF. */
export function numeroCuentaMacro(digitos: string) {
  const d = digitos.replace(/\D/g, "");
  return d.length === 15
    ? `${d[0]}-${d.slice(1, 4)}-${d.slice(4, 14)}-${d[14]}`
    : digitos.trim();
}

export function esUltimosMovimientosMacro(filas: Celda[][]) {
  return (
    filas.slice(0, 3).some((f) => /^Últimos Movimientos$/i.test(texto(f[0]))) &&
    filas.some(
      (f) => texto(f[0]) === "Fecha" && f.some((c) => texto(c) === "Importe"),
    )
  );
}

export function importarUltimosMovimientosMacro(
  filas: Celda[][],
): ResumenBancario {
  const dato = (etiqueta: string) =>
    texto(
      filas
        .find((f) => texto(f[0]) === etiqueta)
        ?.find((c, i) => i > 0 && texto(c)),
    );
  const enc = filas.findIndex(
    (f) => texto(f[0]) === "Fecha" && f.some((c) => texto(c) === "Importe"),
  );
  if (enc === -1)
    throw new Error(
      "No encontré la tabla de movimientos (Fecha, Concepto, Importe, Saldo).",
    );
  const col = (nombre: string) =>
    filas[enc].findIndex((c) => texto(c) === nombre);
  const [cFecha, cRef, cConcepto, cImporte, cSaldo] = [
    col("Fecha"),
    col("Nro. de Referencia"),
    col("Concepto"),
    col("Importe"),
    col("Saldo"),
  ];
  if ([cFecha, cConcepto, cImporte].some((i) => i === -1))
    throw new Error(
      "Faltan columnas en el archivo de Últimos Movimientos (Fecha, Concepto o Importe).",
    );

  const movimientos: MovimientoBancario[] = [];
  for (const f of filas.slice(enc + 1)) {
    const dia = fecha(f[cFecha]);
    const importe = numero(f[cImporte]);
    if (!dia || importe === null) continue;
    movimientos.push({
      fecha: dia,
      descripcion: texto(f[cConcepto]),
      referencia: cRef === -1 ? "" : texto(f[cRef]),
      importe,
      saldo: cSaldo === -1 ? null : numero(f[cSaldo]),
      pagina: 1,
    });
  }
  if (!movimientos.length) throw new Error("El archivo no trae movimientos.");
  // El banco los lista del más nuevo al más viejo: se dan vuelta (sin perder el orden del mismo día).
  movimientos.reverse();

  const controles: string[] = [];
  for (let i = 1; i < movimientos.length; i++) {
    const a = movimientos[i - 1];
    const b = movimientos[i];
    if (
      a.saldo !== null &&
      b.saldo !== null &&
      Math.abs(a.saldo + b.importe - b.saldo) > 0.011
    )
      controles.push(
        `El saldo después de "${b.descripcion}" del ${b.fecha} debería ser ${b.saldo}.`,
      );
  }
  const primero = movimientos[0];
  const ultimo = movimientos.at(-1)!;
  const empresa = texto(
    filas.find((f) => /^Empresa:/.test(texto(f[0])))?.[0],
  ).match(/^Empresa:\s*(\d{11})\s*-\s*(.+)$/);
  const cuenta: CuentaBancaria = {
    banco: "Banco Macro",
    tipo: dato("Tipo").toUpperCase(),
    numero: numeroCuentaMacro(dato("Número")),
    moneda: /D[OÓ]LAR/i.test(dato("Moneda")) ? "USD" : "ARS",
    saldoInicial:
      primero.saldo === null
        ? null
        : Math.round((primero.saldo - primero.importe) * 100) / 100,
    saldoFinal: ultimo.saldo,
    movimientos,
    impuestoDebitosCreditos: null,
  };
  return {
    banco: "Banco Macro",
    titular: empresa?.[2] ?? texto(filas[2]?.[0]),
    cuit: empresa?.[1] ?? "",
    desde: primero.fecha,
    hasta: ultimo.fecha,
    cuentas: [cuenta],
    controles,
    provisorio: true,
  };
}
