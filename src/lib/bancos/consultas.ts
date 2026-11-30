// Consultas al cliente sobre movimientos del banco que el estudio no sabe qué son.
import type { MovimientoBancario } from "./tipos";

export interface ConsultaBanco {
  id?: string;
  /** Identifica el movimiento del banco aunque se vuelva a subir el resumen. */
  clave: string;
  fecha: string;
  descripcion: string;
  importe: number;
  cuenta: string;
  pregunta: string;
  respuesta: string;
  respondidaEn?: string | null;
}

export const PREGUNTA_GENERICA = "¿De qué es este movimiento?";

export function claveMovimiento(m: MovimientoBancario, cuenta: string) {
  return [
    cuenta,
    m.fecha,
    Math.round(m.importe * 100),
    m.descripcion.trim(),
  ].join("|");
}

export function nuevaConsulta(
  m: MovimientoBancario,
  cuenta: string,
  pregunta = PREGUNTA_GENERICA,
): ConsultaBanco {
  return {
    clave: claveMovimiento(m, cuenta),
    fecha: m.fecha,
    descripcion: m.descripcion,
    importe: m.importe,
    cuenta,
    pregunta: pregunta.trim() || PREGUNTA_GENERICA,
    respuesta: "",
  };
}

const fecha = (iso: string) => iso.split("-").reverse().join("/");
const importe = (n: number) =>
  `$ ${n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Texto para mandar por WhatsApp o mail con las consultas sin responder. */
export function textoConsultas(
  consultas: ConsultaBanco[],
  empresa: string,
): string {
  const pendientes = consultas.filter((c) => !c.respuesta.trim());
  return [
    `Hola! Estamos conciliando el banco de ${empresa} y necesitamos que nos digas de qué son estos movimientos:`,
    "",
    ...pendientes.map(
      (c, i) =>
        `${i + 1}. ${fecha(c.fecha)} · ${importe(c.importe)} · ${c.descripcion}${c.pregunta && c.pregunta !== PREGUNTA_GENERICA ? ` — ${c.pregunta}` : ""}`,
    ),
    "",
    "Podés contestar desde el sistema (en Inicio) o respondiendo este mensaje. ¡Gracias!",
  ].join("\n");
}

/** Planilla con las consultas (y las respuestas que ya llegaron). */
export async function excelConsultas(
  consultas: ConsultaBanco[],
  empresa: string,
) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "DC Consultora";
  const ws = wb.addWorksheet("Consultas", {
    views: [{ state: "frozen", ySplit: 3 }],
  });
  ws.getCell("A1").value = `Movimientos del banco a aclarar · ${empresa}`;
  ws.getCell("A1").font = { bold: true, size: 14, color: { argb: "FF591101" } };
  ws.getRow(3).values = [
    "Fecha",
    "Cuenta",
    "Descripción del banco",
    "Importe",
    "Consulta",
    "Respuesta del cliente",
  ];
  ws.getRow(3).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(3).eachCell((c) => {
    c.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF591101" },
    };
  });
  for (const c of [...consultas].sort((a, b) => a.fecha.localeCompare(b.fecha)))
    ws.addRow([
      new Date(`${c.fecha}T12:00:00Z`),
      c.cuenta,
      c.descripcion,
      c.importe,
      c.pregunta,
      c.respuesta,
    ]);
  ws.getColumn(1).numFmt = "dd/mm/yyyy";
  ws.getColumn(4).numFmt = "#,##0.00;[Red]-#,##0.00";
  [11, 18, 48, 15, 36, 48].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.getColumn(6).alignment = { wrapText: true, vertical: "top" };
  return new Blob([await wb.xlsx.writeBuffer()], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
