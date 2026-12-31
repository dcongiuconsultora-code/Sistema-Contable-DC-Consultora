import { describe, expect, it } from "vitest";
import { asientoCompra, generarDiario } from "./diario";
import {
  grupoDe,
  proveedoresDeCompras,
  sugerirCuenta,
} from "./cuentas-proveedor";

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

  it("la factura de honorarios va contra Honorarios a pagar y su pago la cancela", async () => {
    const a = asientoCompra(
      compra("27000000001", "PROFESIONAL DEMO", 300),
      "5.3.01.005",
    );
    expect(a.lineas.map((l) => [l.cuenta, l.debe, l.haber])).toEqual([
      ["5.3.01.005", 300, 0],
      ["2.1.07.006", 0, 300],
    ]);
    const luz = asientoCompra(
      compra("30000000002", "EDESA S.A.", 50),
      "5.3.01.009",
    );
    // Los servicios no son proveedores de mercadería: van a Acreedores comerciales varios.
    expect(luz.lineas.at(-1)?.cuenta).toBe("2.1.01.006");

    // Sin asignar la cuenta, alcanza con que se le hayan pagado honorarios.
    const { generarDiario } = await import("./diario");
    const pagos = [
      {
        id: "1",
        tipo: "honorarios",
        fecha: "2026-10-10",
        importe: 300,
        medio: "banco_cc",
        contraparte: "PROFESIONAL DEMO",
        cuitContraparte: "27000000001",
        conFactura: true,
        nota: "",
        estado: "aprobado",
      },
      {
        id: "2",
        tipo: "pago_proveedor",
        fecha: "2026-11-10",
        importe: 300,
        medio: "banco_cc",
        contraparte: "PROFESIONAL DEMO",
        cuitContraparte: "27000000001",
        nota: "",
        estado: "aprobado",
      },
    ] as never;
    const d = generarDiario({
      ventas: [],
      compras: [compra("27000000001", "PROFESIONAL DEMO", 300)],
      movimientos: pagos,
      banco: [],
    });
    const saldo = (cuenta: string) =>
      d
        .flatMap((x) => x.lineas)
        .filter((l) => l.cuenta === cuenta)
        .reduce((t, l) => t + l.debe - l.haber, 0);
    expect(saldo("5.3.01.005")).toBe(300);
    expect(saldo("2.1.07.006")).toBe(300); // dos pagos contra una factura: queda 300 a favor
    expect(saldo("2.1.01.001")).toBe(0);
  });

  it("el tique de combustible cierra aunque ARCA no informe los impuestos al combustible", () => {
    const tique = {
      ...(compra("30000000003", "ESTACION DEMO", 0) as object),
      netoGravado: 43754,
      noGravado: 0,
      iva: 9188.34,
      otrosTributos: 0,
      total: 59999.93,
    } as never;
    const a = asientoCompra(tique, "5.3.01.018");
    const debe = a.lineas.reduce((t, l) => t + l.debe, 0);
    const haber = a.lineas.reduce((t, l) => t + l.haber, 0);
    expect(Math.round(debe * 100) / 100).toBe(haber);
    expect(a.lineas[0]).toMatchObject({ cuenta: "5.3.01.018", debe: 50811.59 });
  });
});

describe("materia prima de la unidad que fabrica", () => {
  it("a los proveedores de la fábrica se les sugiere Compras de materias primas", () => {
    const l = proveedoresDeCompras(
      [
        compra("30600000006", "CORRALON DEMO SRL", 900),
        compra("30500000005", "EDESA DEMO SA", 50),
      ],
      {},
      [],
      new Set(["30600000006", "30500000005"]),
    );
    expect(Object.fromEntries(l.map((p) => [p.cuit, p.sugerida]))).toEqual({
      "30600000006": "5.1.01.005",
      "30500000005": "5.3.01.009",
    });
  });
});

describe("honorarios de directores", () => {
  it("la factura y el pago van contra Honorarios de directores a pagar", () => {
    const d = generarDiario({
      ventas: [],
      compras: [compra("27000000002", "SOCIA DEMO", 1000)],
      movimientos: [
        {
          id: "1",
          tipo: "honorarios",
          fecha: "2026-10-10",
          importe: 1000,
          medio: "banco_cc",
          contraparte: "SOCIA DEMO",
          cuitContraparte: "27000000002",
          conFactura: true,
          nota: "",
          estado: "aprobado",
        },
      ] as never,
      banco: [],
      cuentasProveedor: { "27000000002": "5.3.01.006" },
    });
    const saldo = (cuenta: string) =>
      d
        .flatMap((x) => x.lineas)
        .filter((l) => l.cuenta === cuenta)
        .reduce((t, l) => t + l.debe - l.haber, 0);
    expect(saldo("5.3.01.006")).toBe(1000);
    expect(saldo("2.1.06.002")).toBe(0);
    expect(saldo("2.1.07.006")).toBe(0);
    expect(saldo("2.1.01.001")).toBe(0);
  });
});

describe("bancos, seguros y gastos que no son proveedores", () => {
  it("sugiere seguros y banco, y agrupa cada uno en su lista", () => {
    expect(
      sugerirCuenta("30000000005", "LA MERCANTIL ANDINA CIA ARG DE SEG", []),
    ).toBe("5.3.01.015");
    expect(sugerirCuenta("30000000006", "BANCO DEMO SA", [])).toBe("banco");
    expect(
      sugerirCuenta("30000000007", "CONSEJO PROFESIONAL DE CS ECONOMICAS", []),
    ).toBe("5.3.01.028");
    expect(grupoDe(undefined)).toBe("proveedor");
    expect(grupoDe("5.1.01.005")).toBe("proveedor");
    expect(grupoDe("5.3.01.015")).toBe("gastos");
    expect(grupoDe("5.3.01.005")).toBe("honorarios");
    expect(grupoDe("banco")).toBe("banco");
  });

  it("la factura del banco no se contabiliza: ya la registró el resumen", () => {
    const d = generarDiario({
      ventas: [],
      compras: [compra("30000000006", "BANCO DEMO SA", 1000)],
      movimientos: [],
      banco: [],
      cuentasProveedor: { "30000000006": "banco" },
    });
    expect(d).toEqual([]);
  });

  it("al banco se lo reconoce por el nombre aunque no se le haya asignado cuenta", () => {
    const d = generarDiario({
      ventas: [],
      compras: [compra("30000000006", "BANCO DEMO SA", 1000)],
      movimientos: [],
      banco: [],
    });
    expect(d).toEqual([]);
  });
});
