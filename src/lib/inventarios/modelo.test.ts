import { describe, expect, it } from "vitest";
import { modeloExcelInventario } from "./inventarios";

describe("modelo de inventario armado para una fábrica", () => {
  it("trae las órdenes en proceso y las últimas compras", async () => {
    const datos = await modeloExcelInventario({
      enProceso: [
        {
          producto: "Pedido 2612-001 · Cliente Demo · Mostrador",
          materiales: 120000,
        },
      ],
      ultimasCompras: [
        {
          fecha: "2026-12-10",
          proveedor: "CORRALON DEMO",
          comprobante: "Factura A 00001-00000001",
          neto: 50000,
        },
      ],
    });
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(datos);
    const inv = wb.getWorksheet("Inventario")!;
    expect(inv.getCell("A2").value).toBe("En proceso");
    expect(inv.getCell("B2").value).toContain("2612-001");
    expect(inv.getCell("C2").value).toBe(1);
    expect(inv.getCell("E2").value).toBe(120000);
    expect(
      wb.getWorksheet("Últimas compras (precios)")!.getCell("B2").value,
    ).toBe("CORRALON DEMO");
  });
});
