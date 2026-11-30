import { describe, expect, it } from "vitest";
import { clasificarMovimiento } from "@/lib/bancos/clasificar";
import { nombreTarjeta } from "@/lib/bancos/conciliacion";
import { generarAsiento, totalesAsiento, validarMovimiento } from "./asiento";
import type { Movimiento } from "./tipos";

const pago: Movimiento = {
  id: "t1",
  tipo: "tarjeta",
  fecha: "2026-11-10",
  importe: 150000,
  medio: "banco_cc",
  contraparte: "Tarjeta Naranja",
  cuitContraparte: "",
  nota: "",
  estado: "aprobado",
};

describe("pago de tarjeta de crédito", () => {
  it("cancela Tarjetas de crédito a pagar contra el banco", () => {
    const a = generarAsiento(pago);
    expect(a.map((l) => [l.cuenta, l.debe, l.haber])).toEqual([
      ["2.1.01.004", 150000, 0],
      ["1.1.01.006", 0, 150000],
    ]);
    expect(validarMovimiento(pago)).toEqual([]);
  });

  it("separa intereses e IVA del resumen", () => {
    const a = generarAsiento({
      ...pago,
      desglose: [
        { cuenta: "5.4.01.001", importe: 10000 },
        { cuenta: "1.1.04.004", importe: 2100 },
      ],
    });
    expect(a.map((l) => [l.cuenta, l.debe, l.haber])).toEqual([
      ["2.1.01.004", 137900, 0],
      ["5.4.01.001", 10000, 0],
      ["1.1.04.004", 2100, 0],
      ["1.1.01.006", 0, 150000],
    ]);
    expect(totalesAsiento(a).balancea).toBe(true);
  });

  it("reconoce el débito del banco", () => {
    const m = {
      fecha: "2026-11-10",
      descripcion: "DEBITO PAGO TARJETA NARANJA",
      importe: -150000,
    };
    expect(clasificarMovimiento(m as never).cuenta).toBe("2.1.01.004");
    expect(nombreTarjeta(m.descripcion)).toBe("Tarjeta Naranja");
    // Una transferencia a la billetera Naranja X no es pago de tarjeta.
    expect(
      clasificarMovimiento({ ...m, descripcion: "TRANSF NARANJA X" } as never)
        .cuenta,
    ).not.toBe("2.1.01.004");
  });

  it("las comisiones del Posnet van a su cuenta", () => {
    const m = {
      fecha: "2026-11-10",
      descripcion: "COMISION POSNET LIQ 123",
      importe: -2500,
    };
    expect(clasificarMovimiento(m as never).cuenta).toBe("5.2.01.012");
    expect(
      clasificarMovimiento({
        ...m,
        descripcion: "COMISION MANTENIMIENTO CUENTA",
      } as never).cuenta,
    ).toBe("5.3.01.024");
  });

  it("los intereses de una cuota se pueden cargar al socio", () => {
    const a = generarAsiento({
      ...pago,
      tipo: "prestamo",
      cuenta: "cuota",
      importe: 100000,
      desglose: [{ cuenta: "1.1.04.023", importe: 30000 }],
    });
    expect(a.map((l) => [l.cuenta, l.debe, l.haber])).toEqual([
      ["2.1.02.002", 70000, 0],
      ["1.1.04.023", 30000, 0],
      ["1.1.01.006", 0, 150000 - 50000],
    ]);
  });
});
