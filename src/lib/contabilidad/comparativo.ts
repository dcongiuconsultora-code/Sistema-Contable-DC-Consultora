// Comparativo del balance: los importes del ejercicio anterior se toman del balance cerrado que se
// importó (modelo RT 54) y se pasan a la columna "comparativo" de cada estado y anexo del balance
// nuevo, reexpresados a moneda de cierre cuando corresponde.
import type { Workbook } from "exceljs";

/** Hoja → celda de destino (columna comparativo del balance nuevo) → importe del ejercicio anterior. */
export type Comparativo = Record<string, Record<string, number>>;

type Hojas = Record<string, unknown[][]>;

const rango = (desde: number, hasta: number) =>
  Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i);

/** [hoja, columna actual, columna comparativo, filas]: la columna actual del balance anterior pasa a comparativo. */
const COLUMNAS: [string, string, string, number[]][] = [
  ["2-ER", "C", "D", [9, 10, 11, 13, 14, 15, 16, 17, 18, 19, 21]],
  ["3-EEPN", "K", "L", [10, 11, 13, 14, 15, 16, 17]],
  ["4-EFE (Sintetico)", "C", "D", [9, 10, 12, 17, 18, 21, 22, 24, 25, 26]],
  [
    "4B-EFE (DIRECTO)",
    "C",
    "D",
    [9, 10, 12, ...rango(17, 28), ...rango(32, 41), ...rango(44, 48), 50],
  ],
  ["6-A y P ME", "E", "F", [14, 15, 16, 19, 20, 26, 27, 30]],
  ["7-A B.Uso", "I", "J", rango(9, 17)],
  ["8-A PdI", "I", "J", rango(9, 13)],
  ["9-A A Int", "I", "J", rango(9, 17)],
  ["10-A Prev", "G", "H", [11, 12, 13, 14, 15, 18, 19, 25, 28]],
  ["11-A CV", "B", "C", [9, 10, 11, 12, 13, 18, 19, 21, 23, 28, 29, 30, 31]],
  ["12-A CP y Gtos", "F", "G", rango(7, 21)],
  ["NOTAS", "B", "C", [259, 260, 261, 268, 269, 272]],
];

/** [hoja, fila origen, fila destino, columnas]: un bloque del año anterior pasa a su bloque comparativo. */
const FILAS: [string, number, number, string[]][] = [
  ["7-A B.Uso", 19, 20, ["B", "C", "D", "E", "F", "G", "H", "I"]],
  ["8-A PdI", 14, 15, ["B", "C", "D", "E", "F", "G", "H", "I"]],
  ["9-A A Int", 19, 20, ["B", "C", "D", "E", "F", "G", "H", "I"]],
  ["10-A Prev", 20, 21, ["B", "C", "D", "E", "F", "G"]],
  ["10-A Prev", 30, 31, ["B", "C", "D", "E", "F", "G"]],
  ["12-A CP y Gtos", 23, 24, ["B", "C", "D", "E", "F"]],
  ["13-A TyS PR", 12, 18, ["B", "C", "D"]],
  ["13-A TyS PR", 13, 19, ["B", "C", "D"]],
  ["13-A TyS PR", 28, 28, ["B:D", "C:E"]],
  ["13-A TyS PR", 29, 29, ["B:D", "C:E"]],
];

/** Fórmulas del modelo que vienen como 0 fijo en la columna comparativo y hay que sumar. */
const FORMULAS: [string, string, string][] = [
  ["4B-EFE (DIRECTO)", "D29", "SUM(D17:D28)"],
  ["4B-EFE (DIRECTO)", "D42", "SUM(D32:D41)"],
  ["4B-EFE (DIRECTO)", "D49", "SUM(D44:D48)"],
  ["4B-EFE (DIRECTO)", "D11", "D9+D10"],
  ["4-EFE (Sintetico)", "D11", "D9+D10"],
  ["4-EFE (Sintetico)", "D27", "D25+D22+D18+D26"],
];

const indice = (col: string) =>
  col
    .toUpperCase()
    .split("")
    .reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

function numero(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const t = v.replace(/[$\s]/g, "");
    if (!/^\(?-?[\d.,]+\)?$/.test(t)) return null;
    const negativo = t.startsWith("(") || t.startsWith("-");
    const limpio = t.replace(/[()-]/g, "");
    const n = Number(
      limpio.includes(",")
        ? limpio.replace(/\./g, "").replace(",", ".")
        : limpio,
    );
    return Number.isFinite(n) ? (negativo ? -n : n) : null;
  }
  return null;
}

const normal = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

function hoja(hojas: Hojas, nombre: string) {
  const buscado = normal(nombre);
  const clave = Object.keys(hojas).find((h) => normal(h) === buscado);
  return clave ? hojas[clave] : undefined;
}

/** Lee del balance cerrado (modelo RT 54) los importes de todos los estados y anexos. */
export function leerComparativo(hojas: Hojas): Comparativo {
  const comp: Comparativo = {};
  const guardar = (h: string, destino: string, v: number | null) => {
    if (v === null || Math.abs(v) < 0.005) return;
    (comp[h] ??= {})[destino] = Math.round(v * 100) / 100;
  };
  const leer = (filas: unknown[][], col: string, fila: number) =>
    numero(filas[fila - 1]?.[indice(col)]);
  for (const [h, origen, destino, filas] of COLUMNAS) {
    const datos = hoja(hojas, h);
    if (!datos) continue;
    for (const f of filas) guardar(h, `${destino}${f}`, leer(datos, origen, f));
  }
  for (const [h, filaOrigen, filaDestino, columnas] of FILAS) {
    const datos = hoja(hojas, h);
    if (!datos) continue;
    for (const c of columnas) {
      const [colOrigen, colDestino = colOrigen] = c.split(":");
      guardar(
        h,
        `${colDestino}${filaDestino}`,
        leer(datos, colOrigen, filaOrigen),
      );
    }
  }
  // El modelo combina celdas de dos renglones (9-10, 13-14 y 17-18): si vienen combinadas, el
  // importe aparece repetido en las dos y es uno solo.
  const er = comp["2-ER"];
  if (er) {
    for (const [a, b, destino] of [
      ["D9", "D10", "D10"],
      ["D13", "D14", "D13"],
      ["D17", "D18", "D17"],
    ]) {
      if (er[a] === undefined || er[a] !== er[b]) continue;
      const v = er[a];
      delete er[a];
      delete er[b];
      er[destino] = v;
    }
    if (er.D9 !== undefined) {
      er.D10 = Math.round(((er.D10 ?? 0) + er.D9) * 100) / 100;
      delete er.D9;
    }
  }
  return comp;
}

export function hayComparativo(c: Comparativo | null | undefined) {
  return !!c && Object.values(c).some((h) => Object.keys(h).length > 0);
}

/**
 * Completa la columna comparativo del modelo con los importes del ejercicio anterior,
 * multiplicados por el coeficiente de reexpresión (1 si va en cifras históricas).
 */
export function aplicarComparativo(
  wb: Workbook,
  comp: Comparativo,
  coeficiente: number,
) {
  for (const [h, celdas] of Object.entries(comp)) {
    const ws = wb.getWorksheet(h);
    if (!ws) continue;
    for (const [celda, valor] of Object.entries(celdas)) {
      const c = ws.getCell(celda);
      // Las celdas combinadas se escriben en la principal.
      const destino = c.isMerged ? c.master : c;
      destino.value = Math.round(valor * coeficiente * 100) / 100;
    }
  }
  for (const [h, celda, formula] of FORMULAS) {
    const ws = wb.getWorksheet(h);
    if (ws && comp[h]) ws.getCell(celda).value = { formula };
  }
}

/** Renglones del estado de resultados del ejercicio anterior (para mostrarlos en pantalla). */
const RENGLONES_ER: Record<string, number[]> = {
  ventas: [10],
  costo: [11],
  comercializacion: [13],
  administracion: [14],
  financieros: [17],
  otros: [15, 16, 18, 19],
  impuesto: [21],
};

export function resultadosAnteriores(
  comp: Comparativo | null | undefined,
  coeficiente: number,
): Record<string, number> | null {
  const er = comp?.["2-ER"];
  if (!er) return null;
  return Object.fromEntries(
    Object.entries(RENGLONES_ER).map(([clave, filas]) => [
      clave,
      Math.round(
        filas.reduce((t, f) => t + (er[`D${f}`] ?? 0), 0) * coeficiente * 100,
      ) / 100,
    ]),
  );
}
