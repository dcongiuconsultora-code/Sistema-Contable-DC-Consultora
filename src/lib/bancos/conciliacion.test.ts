import { describe, expect, it } from "vitest";
import { conciliarResumen } from "./conciliacion";

describe("cheques que paga el banco", () => {
  const resumen = (movs: [string, number][]) =>
    ({
      banco: "Banco Demo",
      cuit: "30712345674",
      desde: "2026-01-01",
      hasta: "2026-01-31",
      controles: [],
      cuentas: [
        {
          banco: "Banco Demo",
          tipo: "CC",
          numero: "1",
          movimientos: movs.map(([fecha, importe]) => ({
            fecha,
            importe,
            descripcion: "PAGO DE CHEQUE DE CAMARA",
            saldo: null,
          })),
        },
      ],
    }) as never;
  it("si no hay cheque registrado ni del año anterior, queda sin registrar", () => {
    const c = conciliarResumen(
      resumen([
        ["2026-01-05", -100000],
        ["2026-01-20", -500000],
      ]),
      [],
      undefined,
      undefined,
      { chequesIniciales: 100000 },
    );
    expect(c.filas.map((f) => f.estado)).toEqual([
      "automatico",
      "sin_registrar",
    ]);
    expect(c.filas[0].clasificacion.concepto).toMatch(/ejercicio anterior/);
  });
});

describe("transferencias recibidas de empresas", () => {
  it("si no es un cliente conocido, no se da por cobrada sola", () => {
    const r = {
      banco: "Banco Demo",
      cuit: "30712345674",
      desde: "2026-11-01",
      hasta: "2026-11-30",
      controles: [],
      cuentas: [
        {
          banco: "Banco Demo",
          tipo: "CC",
          numero: "1",
          movimientos: [
            ["TRANSF:ABC-30700000007", 4000000],
            ["ING TRANSF:JUAN PEREZ-20111111112", 15000],
          ].map(([descripcion, importe]) => ({
            fecha: "2026-11-19",
            importe,
            descripcion,
            referencia: "",
            saldo: null,
            pagina: 1,
          })),
        },
      ],
    } as never;
    const c = conciliarResumen(r, []);
    expect(c.filas.map((f) => f.estado)).toEqual([
      "sin_registrar",
      "automatico",
    ]);
  });
});
