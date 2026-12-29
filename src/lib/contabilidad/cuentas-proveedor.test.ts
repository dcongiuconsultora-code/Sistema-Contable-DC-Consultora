import { describe, expect, it } from "vitest";
import { asientoCompra } from "./diario";
import { proveedoresDeCompras, sugerirCuenta } from "./cuentas-proveedor";

const compra = (cuit: string, nombre: string, neto: number) =>
  ({
    fecha: "2026-10-01",
    tipoNombre: "Factura C",
    puntoVenta: 1,
    numeroDesde: 1,
    cuitContraparte: cuit,
    contraparte: nombre,
    netoGravado: 0,
    noGravado: neto,
    exento: 0,
    iva: 0,
    otrosTributos: 0,
    total: neto,
  }) as never;

describe("cuenta de gasto de cada proveedor", () => {
  it("sugiere honorarios si se le pagaron honorarios y por el nombre", () => {
    const pagos = [
      { tipo: "honorarios", cuitContraparte: "27000000001" },
    ] as never;
    expect(sugerirCuenta("27000000001", "PROFESIONAL DEMO", pagos)).toBe(
      "5.3.01.005",
    );
    expect(sugerirCuenta("30000000002", "EDESA S.A.", [])).toBe("5.3.01.009");
    expect(sugerirCuenta("30000000003", "YPF SA", [])).toBe("5.3.01.018");
    expect(sugerirCuenta("30000000004", "DISTRIBUIDORA DEMO", [])).toBeNull();
  });

  it("arma la lista por proveedor con lo asignado", () => {
    const l = proveedoresDeCompras(
      [
        compra("30000000002", "EDESA S.A.", 100),
        compra("30000000002", "EDESA S.A.", 50),
        compra("30000000004", "DISTRIBUIDORA DEMO", 500),
      ],
      { "30000000004": "5.1.01.004" },
      [],
    );
    expect(
      l.map((p) => [p.cuit, p.facturas, p.neto, p.cuenta, p.sugerida]),
    ).toEqual([
      ["30000000004", 1, 500, "5.1.01.004", null],
      ["30000000002", 2, 150, null, "5.3.01.009"],
    ]);
  });

  it("la factura va contra la cuenta del proveedor", () => {
    const a = asientoCompra(
      compra("27000000001", "PROFESIONAL DEMO", 300),
      "5.3.01.005",
    );
    expect(a.lineas.map((l) => [l.cuenta, l.debe, l.haber])).toEqual([
      ["5.3.01.005", 300, 0],
      ["2.1.01.001", 0, 300],
    ]);
  });
});
