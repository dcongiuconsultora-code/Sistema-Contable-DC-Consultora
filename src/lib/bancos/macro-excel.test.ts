import { describe, expect, it } from "vitest";
import type { Celda } from "@/lib/arca/tipos";
import {
  esUltimosMovimientosMacro,
  importarUltimosMovimientosMacro,
  numeroCuentaMacro,
} from "./macro-excel";
import { consolidar } from "./resumenes";
import type { ResumenBancario } from "./tipos";

// Como lo baja el home banking: del más nuevo al más viejo, fechas como número de serie de Excel.
const filas: Celda[][] = [
  ["Últimos Movimientos"],
  [],
  ["CUENTA DEMO"],
  [],
  ["Tipo", null, "Cuenta Corriente"],
  ["Número", null, "312300012345678"],
  ["Moneda", null, "PESOS"],
  [
    "Fecha",
    null,
    null,
    "Nro. de Referencia",
    "Causal",
    "Concepto",
    "Importe",
    null,
    null,
    null,
    "Saldo",
  ],
  [
    46386,
    null,
    null,
    "3",
    "4202",
    "PROVEEDOR DEMO",
    -300,
    null,
    null,
    null,
    1200,
  ],
  [
    46386,
    null,
    null,
    "2",
    "4",
    "  DEBITO FISCAL IVA BASICO",
    -21,
    null,
    null,
    null,
    1500,
  ],
  [
    46360,
    null,
    null,
    "1",
    "4543",
    "ING TRANSF:CLIENTE DEMO &amp; CIA",
    500,
    null,
    null,
    null,
    1521,
  ],
  ["Fecha de descarga: 02/01/2027 11:01:48"],
  ["Empresa: 30700000007 - EMPRESA DEMO SAS"],
];

describe("Últimos movimientos de Banco Macro (Excel)", () => {
  it("lee cuenta, fechas, importes y saldos en orden", () => {
    expect(esUltimosMovimientosMacro(filas)).toBe(true);
    const r = importarUltimosMovimientosMacro(filas);
    expect(r).toMatchObject({
      provisorio: true,
      cuit: "30700000007",
      titular: "EMPRESA DEMO SAS",
      desde: "2026-12-04",
      hasta: "2026-12-30",
      controles: [],
    });
    const c = r.cuentas[0];
    expect(c.numero).toBe("3-123-0001234567-8");
    expect(c.saldoInicial).toBe(1021);
    expect(c.saldoFinal).toBe(1200);
    expect(
      c.movimientos.map((m) => [m.fecha, m.descripcion, m.importe]),
    ).toEqual([
      ["2026-12-04", "ING TRANSF:CLIENTE DEMO & CIA", 500],
      ["2026-12-30", "DEBITO FISCAL IVA BASICO", -21],
      ["2026-12-30", "PROVEEDOR DEMO", -300],
    ]);
    expect(numeroCuentaMacro("412300098765432")).toBe("4-123-0009876543-2");
  });

  it("cuando llega el resumen en PDF de esas fechas, manda el PDF y no se duplica", () => {
    const provisorio = importarUltimosMovimientosMacro(filas);
    const pdf: ResumenBancario = {
      banco: "Banco Macro",
      titular: "EMPRESA DEMO SAS",
      cuit: "30700000007",
      desde: "2026-12-01",
      hasta: "2026-12-29",
      controles: [],
      cuentas: [
        {
          ...provisorio.cuentas[0],
          tipo: "CUENTA CORRIENTE BANCARIA",
          saldoFinal: 1500,
          movimientos: [
            {
              fecha: "2026-12-04",
              descripcion: "TRANSFERENCIA CLIENTE DEMO",
              referencia: "x",
              importe: 500,
              saldo: 1521,
              pagina: 1,
            },
          ],
        },
      ],
    };
    const c = consolidar([
      { nombre: "ultimos.xls", resumen: provisorio },
      { nombre: "resumen.pdf", resumen: pdf },
    ])!.cuentas[0];
    // El del 04/12 viene solo del PDF; los del 30/12 (después del resumen) quedan del Excel.
    expect(c.movimientos.map((m) => m.descripcion)).toEqual([
      "TRANSFERENCIA CLIENTE DEMO",
      "DEBITO FISCAL IVA BASICO",
      "PROVEEDOR DEMO",
    ]);
    expect(c.saldoFinal).toBe(1200);
  });
});
