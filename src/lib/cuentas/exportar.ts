// Facturas pendientes de cobro (o de pago) para descargar o consultar con el cliente.
import type { CuentaCorriente, Lado } from "./cuenta-corriente";

const fecha = (iso: string) => iso.split("-").reverse().join("/");
const importe = (n: number) =>
  `$ ${n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Mensaje para preguntarle al cliente qué facturas ya cobró (o pagó). */
export function textoPendientes(
  cuentas: CuentaCorriente[],
  lado: Lado,
  empresa: string,
  minimoDias = 0,
): string {
  const lineas = cuentas
    .filter((c) => c.saldo > 0.005)
    .flatMap((c) =>
      c.pendientes
        .filter((p) => p.dias >= minimoDias)
        .map(
          (p) =>
            `• ${c.nombre}: ${p.descripcion} del ${fecha(p.fecha)} · falta ${importe(p.pendiente)} (${p.dias} días)`,
        ),
    );
  const cliente = lado === "cliente";
  return [
    cliente
      ? `Hola! Revisando las cuentas de ${empresa}, estas facturas figuran sin cobrar:`
      : `Hola! Revisando las cuentas de ${empresa}, estas facturas de proveedores figuran sin pagar:`,
    "",
    ...lineas,
    "",
    cliente
      ? "¿Alguna ya te la pagaron (en efectivo, transferencia o cheque)? Si es así, cargala en el sistema en Finanzas → Cuentas corrientes → Cobrar, o decinos cuándo y cómo te pagaron. ¡Gracias!"
      : "¿Alguna ya la pagaste? Si es así, cargala en el sistema en Finanzas → Cuentas corrientes → Pagar, o decinos cuándo y cómo. ¡Gracias!",
  ].join("\n");
}

export function cantidadPendientes(cuentas: CuentaCorriente[], minimoDias = 0) {
  return cuentas
    .filter((c) => c.saldo > 0.005)
    .reduce(
      (t, c) => t + c.pendientes.filter((p) => p.dias >= minimoDias).length,
      0,
    );
}

/** Planilla con el resumen por cliente (o proveedor) y el detalle de facturas pendientes. */
export async function excelPendientes(
  cuentas: CuentaCorriente[],
  lado: Lado,
  empresa: string,
  fechaCorte: string,
) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "DC Consultora";
  const quien = lado === "cliente" ? "Cliente" : "Proveedor";
  const titulo = (
    ws: import("exceljs").Worksheet,
    texto: string,
    fila: number,
    columnas: string[],
  ) => {
    ws.getCell("A1").value = `${texto} · ${empresa}`;
    ws.getCell("A1").font = {
      bold: true,
      size: 14,
      color: { argb: "FF591101" },
    };
    ws.getCell("A2").value = `Al ${fecha(fechaCorte)}`;
    ws.getRow(fila).values = columnas;
    ws.getRow(fila).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(fila).eachCell((c) => {
      c.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF591101" },
      };
    });
  };
  const NUM = "#,##0.00;[Red]-#,##0.00";
  const conSaldo = cuentas
    .filter((c) => Math.abs(c.saldo) > 0.005)
    .sort((a, b) => b.saldo - a.saldo);

  const resumen = wb.addWorksheet("Resumen", {
    views: [{ state: "frozen", ySplit: 4 }],
  });
  titulo(
    resumen,
    lado === "cliente" ? "Saldos de clientes" : "Saldos de proveedores",
    4,
    [
      quien,
      "CUIT",
      "Hasta 30 días",
      "31 a 60",
      "61 a 90",
      "Más de 90",
      "Saldo",
    ],
  );
  for (const c of conSaldo)
    resumen.addRow([
      c.nombre,
      c.cuit,
      c.antiguedad.hasta30,
      c.antiguedad.hasta60,
      c.antiguedad.hasta90,
      c.antiguedad.mas90,
      c.saldo,
    ]);
  const total = resumen.addRow([
    "Total",
    "",
    ...(["hasta30", "hasta60", "hasta90", "mas90"] as const).map((k) =>
      conSaldo.reduce((t, c) => t + c.antiguedad[k], 0),
    ),
    conSaldo.reduce((t, c) => t + Math.max(0, c.saldo), 0),
  ]);
  total.font = { bold: true };
  [34, 14, 15, 15, 15, 15, 16].forEach(
    (w, i) => (resumen.getColumn(i + 1).width = w),
  );
  for (let i = 3; i <= 7; i++) resumen.getColumn(i).numFmt = NUM;

  const detalle = wb.addWorksheet("Facturas pendientes", {
    views: [{ state: "frozen", ySplit: 4 }],
  });
  titulo(
    detalle,
    lado === "cliente" ? "Facturas sin cobrar" : "Facturas sin pagar",
    4,
    [
      quien,
      "CUIT",
      "Fecha",
      "Comprobante",
      "Total",
      "Pendiente",
      "Días",
      lado === "cliente"
        ? "¿Se cobró? ¿Cómo y cuándo?"
        : "¿Se pagó? ¿Cómo y cuándo?",
    ],
  );
  for (const c of conSaldo.filter((x) => x.saldo > 0))
    for (const p of c.pendientes)
      detalle.addRow([
        c.nombre,
        c.cuit,
        new Date(`${p.fecha}T12:00:00Z`),
        p.descripcion,
        p.total,
        p.pendiente,
        p.dias,
        "",
      ]);
  [34, 14, 11, 26, 15, 15, 7, 40].forEach(
    (w, i) => (detalle.getColumn(i + 1).width = w),
  );
  detalle.getColumn(3).numFmt = "dd/mm/yyyy";
  detalle.getColumn(5).numFmt = NUM;
  detalle.getColumn(6).numFmt = NUM;

  return new Blob([await wb.xlsx.writeBuffer()], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
