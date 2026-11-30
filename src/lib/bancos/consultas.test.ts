import { describe, expect, it } from "vitest";
import { generarAsiento } from "@/lib/movimientos/asiento";
import { claveMovimiento, nuevaConsulta, textoConsultas } from "./consultas";

const m = {
  fecha: "2026-09-02",
  descripcion: "TRANSF ELECTRICIDAD DEMO",
  importe: -31567.04,
};

describe("consultas al cliente", () => {
  it("identifica el movimiento y arma el texto con las pendientes", () => {
    const c = nuevaConsulta(m as never, "3-152-1", "¿A quién fue?");
    expect(c.clave).toBe(claveMovimiento(m as never, "3-152-1"));
    const texto = textoConsultas(
      [c, { ...c, clave: "x", respuesta: "Alquiler" }],
      "Empresa Demo",
    );
    expect(texto).toContain("Empresa Demo");
    expect(texto).toContain(
      "1. 02/09/2026 · $ -31.567,04 · TRANSF ELECTRICIDAD DEMO — ¿A quién fue?",
    );
    expect(texto).not.toContain("2.");
  });
});

describe("Convenio Multilateral", () => {
  it("cancela Ingresos brutos a pagar", () => {
    const a = generarAsiento({
      id: "1",
      tipo: "impuesto",
      fecha: "2026-11-15",
      importe: 5000,
      medio: "banco_cc",
      contraparte: "",
      cuitContraparte: "",
      cuenta: "2.1.04.007:cm",
      nota: "",
      estado: "aprobado",
    });
    expect(a[0].cuenta).toBe("2.1.04.007");
  });
});
