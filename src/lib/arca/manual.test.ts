import { describe, expect, it } from "vitest";
import {
  type DatosManuales,
  comprobanteManual,
  erroresManual,
  totalManual,
} from "./manual";

const base: DatosManuales = {
  fecha: "2026-12-10",
  tipoCodigo: 1,
  puntoVenta: 3,
  numero: 125,
  cuit: "30711111111",
  nombre: "Cliente Demo SA",
  neto21: 1000,
  neto105: 200,
  neto27: 0,
  noGravado: 50,
  exento: 0,
  otrosTributos: 30,
  totalSinIva: 0,
};

describe("comprobantes cargados a mano", () => {
  it("factura A con IVA discriminado", () => {
    const c = comprobanteManual(base, "ventas");
    expect(c).toMatchObject({
      tipoNombre: "Factura A",
      letra: "A",
      netoGravado: 1200,
      iva: 231,
      noGravado: 50,
      otrosTributos: 30,
      total: 1511,
      computaIva: true,
      periodo: "2026-12",
    });
    expect(erroresManual(base, "ventas")).toEqual([]);
  });

  it("nota de crédito resta y la C no discrimina IVA", () => {
    expect(comprobanteManual({ ...base, tipoCodigo: 3 }, "ventas").total).toBe(
      -1511,
    );
    const c = comprobanteManual(
      { ...base, tipoCodigo: 11, totalSinIva: 5000, otrosTributos: 0 },
      "compras",
    );
    expect(c).toMatchObject({
      netoGravado: 0,
      iva: 0,
      noGravado: 5000,
      total: 5000,
      computaIva: false,
    });
  });

  it("una factura B recibida no da crédito fiscal; emitida sí lleva IVA", () => {
    const d = { ...base, tipoCodigo: 6, totalSinIva: 1210, otrosTributos: 0 };
    expect(comprobanteManual(d, "compras")).toMatchObject({
      iva: 0,
      noGravado: 1210,
      computaIva: false,
    });
    expect(comprobanteManual(d, "ventas").iva).toBe(231);
  });

  it("controla lo que falta", () => {
    expect(
      erroresManual(
        {
          ...base,
          numero: 0,
          cuit: "",
          neto21: 0,
          neto105: 0,
          noGravado: 0,
          otrosTributos: 0,
        },
        "compras",
      ),
    ).toEqual([
      "Falta el número.",
      "Cargá los importes.",
      "Falta el CUIT del proveedor.",
    ]);
    expect(totalManual({ ...base, cuit: "" }, "ventas")).toBe(1511);
  });
});
