import { describe, expect, it } from "vitest";
import { cuentasCorrientes } from "./cuenta-corriente";
import {
  cantidadPendientes,
  excelPendientes,
  textoPendientes,
} from "./exportar";

const factura = (n: number, fecha: string, total: number) =>
  ({
    fecha,
    tipoNombre: "Factura A",
    puntoVenta: 2,
    numeroDesde: n,
    cuitContraparte: "30711111111",
    contraparte: "KIOSCO DEMO SRL",
    total,
  }) as never;

describe("facturas pendientes para el cliente", () => {
  const cuentas = cuentasCorrientes(
    "cliente",
    [factura(1, "2026-08-01", 1000), factura(2, "2026-11-20", 500)],
    [],
    "2026-11-30",
  );

  it("arma el texto con las facturas de más de N días", () => {
    expect(cantidadPendientes(cuentas, 60)).toBe(1);
    const t = textoPendientes(cuentas, "cliente", "Empresa Demo", 60);
    expect(t).toContain("Empresa Demo");
    expect(t).toContain(
      "KIOSCO DEMO SRL: Factura A 00002-00000001 del 01/08/2026",
    );
    expect(t).not.toContain("00000002");
    expect(cantidadPendientes(cuentas)).toBe(2);
  });

  it("descarga resumen y detalle en Excel", async () => {
    const blob = await excelPendientes(
      cuentas,
      "cliente",
      "Empresa Demo",
      "2026-11-30",
    );
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await blob.arrayBuffer());
    expect(wb.getWorksheet("Resumen")!.getCell("G5").value).toBe(1500);
    expect(wb.getWorksheet("Facturas pendientes")!.rowCount).toBe(6);
  });
});
