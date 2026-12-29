import { describe, expect, it } from "vitest";
import { avisoImputacion, cuenta, etiquetaCuenta } from "./plan";

describe("elegir la cuenta de imputación", () => {
  it("distingue dos cuentas con el mismo nombre", () => {
    expect(etiquetaCuenta(cuenta("4.1.01.004"))).toBe(
      "4.1.01.004 Honorarios profesionales (ingreso)",
    );
    expect(etiquetaCuenta(cuenta("5.3.01.005"))).toBe(
      "5.3.01.005 Honorarios profesionales (gasto)",
    );
  });

  it("avisa cuando un pago va a un ingreso o un cobro a un gasto", () => {
    expect(avisoImputacion("4.1.01.004", false)).toContain("INGRESOS");
    expect(avisoImputacion("5.3.01.005", true)).toContain("GASTOS");
    expect(avisoImputacion("5.3.01.005", false)).toBeNull();
    expect(avisoImputacion("2.1.01.001", false)).toBeNull();
    expect(avisoImputacion(undefined, false)).toBeNull();
  });
});
