import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { leerHojasXlsx } from "@/lib/arca/leer-archivo";
import {
  aplicarComparativo,
  leerComparativo,
  resultadosAnteriores,
} from "./comparativo";

const plantilla = () => {
  const b = readFileSync("public/modelos/rt54-modelo-eecc.xlsx");
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

async function balanceAnterior() {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(plantilla());
  const poner = (h: string, c: string, v: number) => {
    const cel = wb.getWorksheet(h)!.getCell(c);
    (cel.isMerged ? cel.master : cel).value = v;
  };
  // Balance del ejercicio anterior (importes inventados) en la columna "actual".
  poner("2-ER", "C9", 1000000);
  poner("2-ER", "C11", -600000);
  wb.getWorksheet("2-ER")!.unMergeCells("C13:C14");
  poner("2-ER", "C13", -100000);
  poner("2-ER", "C14", -80000);
  poner("2-ER", "C21", -70000);
  poner("3-EEPN", "K17", 150000);
  poner("4B-EFE (DIRECTO)", "C17", 950000);
  poner("4B-EFE (DIRECTO)", "C18", -700000);
  poner("4-EFE (Sintetico)", "C18", 250000);
  poner("7-A B.Uso", "I12", 300000);
  // Los totales del modelo son fórmulas: el archivo guarda su resultado.
  wb.getWorksheet("7-A B.Uso")!.getCell("B19").value = {
    formula: "SUM(B9:B17)",
    result: 500000,
  } as never;
  poner("12-A CP y Gtos", "F11", 90000);
  wb.getWorksheet("12-A CP y Gtos")!.getCell("B23").value = {
    formula: "SUM(B7:B22)",
    result: 40000,
  } as never;
  poner("11-A CV", "B18", 620000);
  poner("NOTAS", "B259", 1000000);
  poner("10-A Prev", "G11", 5000);
  return wb.xlsx.writeBuffer();
}

describe("comparativo del balance", () => {
  it("lee todos los cuadros del balance anterior y los pasa reexpresados", async () => {
    const hojas = await leerHojasXlsx((await balanceAnterior()) as ArrayBuffer);
    const comp = leerComparativo(hojas);
    expect(comp["2-ER"]).toEqual({
      D10: 1000000,
      D11: -600000,
      D13: -100000,
      D14: -80000,
      D21: -70000,
    });
    expect(comp["3-EEPN"]).toEqual({ L17: 150000 });
    expect(comp["4B-EFE (DIRECTO)"]).toEqual({ D17: 950000, D18: -700000 });
    expect(comp["7-A B.Uso"]).toEqual({ J12: 300000, B20: 500000 });
    expect(comp["12-A CP y Gtos"]).toEqual({ G11: 90000, B24: 40000 });
    expect(comp["11-A CV"]).toEqual({ C18: 620000 });
    expect(comp.NOTAS).toEqual({ C259: 1000000 });
    expect(comp["10-A Prev"]).toEqual({ H11: 5000 });

    expect(resultadosAnteriores(comp, 2)).toMatchObject({
      ventas: 2000000,
      costo: -1200000,
      comercializacion: -200000,
      impuesto: -140000,
    });

    const ExcelJS = (await import("exceljs")).default;
    const nuevo = new ExcelJS.Workbook();
    await nuevo.xlsx.load(plantilla());
    nuevo.getWorksheet("2-ER")!.unMergeCells("D9:D10");
    aplicarComparativo(nuevo, comp, 1.5);
    expect(nuevo.getWorksheet("2-ER")!.getCell("D10").value).toBe(1500000);
    expect(nuevo.getWorksheet("7-A B.Uso")!.getCell("J12").value).toBe(450000);
    expect(
      nuevo.getWorksheet("4B-EFE (DIRECTO)")!.getCell("D29").value,
    ).toEqual({ formula: "SUM(D17:D28)" });
  });
});
