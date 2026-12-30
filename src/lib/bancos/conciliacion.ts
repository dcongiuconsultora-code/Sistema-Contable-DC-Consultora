import { normalizarNombre } from "@/lib/cuentas/cuenta-corriente";
import { conciliar } from "@/lib/movimientos/conciliar";
import { medio, type Movimiento } from "@/lib/movimientos/tipos";
import type { Comprobante } from "@/lib/arca/tipos";
import { type Clasificacion, clasificarMovimiento } from "./clasificar";
import type { MovimientoBancario, ResumenBancario } from "./tipos";

export type EstadoConciliacion =
  | "conciliado"
  | "sugerido"
  | "automatico"
  | "sin_registrar";

export interface FilaConciliacion {
  movimiento: MovimientoBancario;
  cuenta: string;
  estado: EstadoConciliacion;
  delCliente?: Movimiento;
  /** Cobro o pago propuesto porque el banco trae el CUIT o el nombre de un cliente o proveedor conocido. */
  sugerencia?: Movimiento;
  clasificacion: Clasificacion;
}

/** Clientes y proveedores conocidos (de Mis Comprobantes), por CUIT. */
export interface Conocidos {
  clientes: Map<string, string>;
  proveedores: Map<string, string>;
}

export interface Conciliacion {
  filas: FilaConciliacion[];
  /** Cobros y pagos que el cliente cargó por banco y no aparecen en el resumen (cheques o transferencias en tránsito, errores). */
  pendientesEnBanco: Movimiento[];
  totales: Record<EstadoConciliacion, { cantidad: number; importe: number }>;
}

function redondear(n: number) {
  return Math.round(n * 100) / 100;
}

function sumarDias(fecha: string, dias: number) {
  return new Date(Date.parse(fecha) + dias * 86400000)
    .toISOString()
    .slice(0, 10);
}

/**
 * Concilia el resumen bancario con los cobros y pagos del cliente:
 * - conciliado: el cliente lo cargó (mismo importe y sentido, hasta 3 días de diferencia);
 * - sugerido: trae el CUIT o el nombre de un cliente o proveedor conocido: se propone el cobro o pago;
 * - automatico: lo resuelven las reglas (retenciones, impuesto al cheque, gastos bancarios...);
 * - sin_registrar: nadie lo cargó todavía.
 */
export function conciliarResumen(
  resumen: ResumenBancario,
  movimientos: Movimiento[],
  conocidos: Conocidos = { clientes: new Map(), proveedores: new Map() },
  /** Facturas cargadas: un débito o crédito del mismo importe se propone como su pago o cobro. */
  facturas: { ventas: Comprobante[]; compras: Comprobante[] } = {
    ventas: [],
    compras: [],
  },
  opciones: {
    /**
     * Cheques emitidos pendientes al inicio (saldo de Cheques diferidos emitidos). Si se indica, cada
     * cheque que debita el banco tiene que cancelar un cheque registrado: si no, queda sin registrar.
     */
    chequesIniciales?: number;
  } = {},
): Conciliacion {
  const usadas = new Set<Comprobante>();
  // Las facturas agrupadas por importe redondeado: así cada movimiento del banco mira solo las de
  // su mismo importe y no recorre todas (con miles de movimientos y facturas eso tardaba mucho).
  const porImporte = new Map<Comprobante[], Map<number, Comprobante[]>>();
  const indice = (lista: Comprobante[]) => {
    let mapa = porImporte.get(lista);
    if (!mapa) {
      mapa = new Map();
      for (const c of lista) {
        if (!(c.total > 0)) continue;
        const k = Math.round(c.total);
        const lista = mapa.get(k);
        if (lista) lista.push(c);
        else mapa.set(k, [c]);
      }
      porImporte.set(lista, mapa);
    }
    return mapa;
  };
  /** La factura que se paga o cobra con este movimiento: mismo importe, hasta 120 días antes. */
  const facturaDe = (
    lista: Comprobante[],
    m: MovimientoBancario,
    cuit?: string,
  ): Comprobante | undefined => {
    const importe = Math.abs(m.importe);
    const k = Math.round(importe);
    const mapa = indice(lista);
    const cercanas = [k - 2, k - 1, k, k + 1, k + 2].flatMap(
      (x) => mapa.get(x) ?? [],
    );
    if (!cercanas.length) return undefined;
    const desde = sumarDias(m.fecha, -120);
    const hasta = sumarDias(m.fecha, 5);
    const candidatas = cercanas.filter(
      (c) =>
        !usadas.has(c) &&
        Math.abs(c.total - importe) <= (importe < 100 ? 0.01 : 1) &&
        c.fecha <= hasta &&
        c.fecha >= desde &&
        (!cuit || c.cuitContraparte === cuit),
    );
    // Sin CUIT conocido solo se propone si hay una única factura con ese importe.
    if (!cuit && candidatas.length !== 1) return undefined;
    const f = candidatas.sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
    if (f) usadas.add(f);
    return f;
  };
  const textoFactura = (c: Comprobante) =>
    `${c.tipoNombre} ${String(c.puntoVenta).padStart(5, "0")}-${String(c.numeroDesde).padStart(8, "0")} del ${c.fecha.slice(8)}/${c.fecha.slice(5, 7)}`;
  const clientePorNombre = new Map(
    [...conocidos.clientes].map(([cuit, nombre]) => [
      normalizarNombre(nombre),
      cuit,
    ]),
  );
  const proveedorPorNombre = new Map(
    [...conocidos.proveedores].map(([cuit, nombre]) => [
      normalizarNombre(nombre),
      cuit,
    ]),
  );
  const tipoCuenta = new Map(
    resumen.cuentas.map((c) => [
      c.numero,
      /AHORRO/i.test(c.tipo) ? "banco_ca" : "banco_cc",
    ]),
  );

  const sugerir = (
    m: MovimientoBancario,
    cuenta: string,
    automatica = false,
  ): Movimiento | undefined => {
    const { cuit, nombre } = sugerenciaDesdeBanco(m, resumen.cuit);
    const base = {
      id: crypto.randomUUID(),
      origen: "banco" as const,
      fecha: m.fecha,
      importe: Math.abs(m.importe),
      medio: tipoCuenta.get(cuenta) ?? "banco_cc",
      nota: m.descripcion,
      estado: "aprobado" as const,
    };
    // Por CUIT y, si el banco lo corta o no lo trae, por nombre.
    const cuitCliente = conocidos.clientes.has(cuit)
      ? cuit
      : clientePorNombre.get(normalizarNombre(nombre));
    if (m.importe > 0) {
      // Un movimiento que ya resuelven las reglas (impuestos, comisiones...) no se toma como el
      // cobro de una factura solo porque coincide el importe.
      if (automatica && !cuitCliente) return undefined;
      const factura = facturaDe(facturas.ventas, m, cuitCliente);
      const cuitFinal = cuitCliente ?? factura?.cuitContraparte;
      if (!cuitFinal) return undefined;
      return {
        ...base,
        tipo: "cobro",
        contraparte:
          conocidos.clientes.get(cuitFinal) ?? factura?.contraparte ?? "",
        cuitContraparte: cuitFinal,
        retenciones: [],
        nota: factura
          ? `Cobro de ${textoFactura(factura)} · ${m.descripcion}`
          : m.descripcion,
      };
    }
    if (m.importe < 0) {
      const cuitProveedor = conocidos.proveedores.has(cuit)
        ? cuit
        : (proveedorPorNombre.get(normalizarNombre(nombre)) ??
          proveedorPorNombre.get(normalizarNombre(m.descripcion)));
      if (automatica && !cuitProveedor) return undefined;
      const factura = facturaDe(facturas.compras, m, cuitProveedor);
      const cuitFinal = cuitProveedor ?? factura?.cuitContraparte;
      if (cuitFinal) {
        return {
          ...base,
          tipo: "pago_proveedor",
          contraparte:
            conocidos.proveedores.get(cuitFinal) ?? factura?.contraparte ?? "",
          cuitContraparte: cuitFinal,
          nota: factura
            ? `Pago de ${textoFactura(factura)} · ${m.descripcion}`
            : m.descripcion,
        };
      }
    }
    return undefined;
  };

  const todos = resumen.cuentas.flatMap((c) =>
    c.movimientos.map((m) => ({ m, cuenta: c.numero })),
  );
  const cruces = conciliar(
    todos.map((x) => x.m),
    movimientos,
  );

  const filas: FilaConciliacion[] = todos.map(({ m, cuenta }) => {
    const delCliente = cruces.get(m);
    let clasificacion = clasificarMovimiento(m);
    const sugerencia = delCliente
      ? undefined
      : sugerir(m, cuenta, clasificacion.automatica);
    let estado: EstadoConciliacion = delCliente
      ? "conciliado"
      : sugerencia
        ? "sugerido"
        : clasificacion.automatica
          ? "automatico"
          : "sin_registrar";
    // Una transferencia recibida de una empresa (o una grande) que no es de un cliente conocido no
    // se da por cobrada sola: hay que ver de qué cliente es (puede pagar otra empresa por él).
    if (
      estado === "automatico" &&
      m.importe > 0 &&
      clasificacion.cuenta === "1.1.03.001"
    ) {
      const { cuit } = sugerenciaDesdeBanco(m, resumen.cuit);
      if (
        cuit &&
        !conocidos.clientes.has(cuit) &&
        (/^3[034]/.test(cuit) || m.importe >= 500000)
      ) {
        estado = "sin_registrar";
        clasificacion = {
          ...clasificacion,
          concepto: "Transferencia recibida: ¿de qué cliente es?",
          automatica: false,
        };
      }
    }
    return {
      movimiento: m,
      cuenta,
      estado,
      delCliente,
      sugerencia,
      clasificacion,
    };
  });

  if (opciones.chequesIniciales !== undefined)
    revisarCheques(filas, movimientos, opciones.chequesIniciales);

  // Los del cliente por banco dentro del período del resumen (con margen) que no se encontraron.
  const usados = new Set([...cruces.values()].map((m) => m.id));
  const desde = resumen.desde ? sumarDias(resumen.desde, -3) : null;
  const hasta = resumen.hasta ? sumarDias(resumen.hasta, 3) : null;
  const pendientesEnBanco = movimientos.filter(
    (m) =>
      m.estado !== "observado" &&
      medio(m.medio).bancario &&
      !usados.has(m.id) &&
      (!desde || m.fecha >= desde) &&
      (!hasta || m.fecha <= hasta),
  );

  const totales = {
    conciliado: { cantidad: 0, importe: 0 },
    sugerido: { cantidad: 0, importe: 0 },
    automatico: { cantidad: 0, importe: 0 },
    sin_registrar: { cantidad: 0, importe: 0 },
  };
  for (const f of filas) {
    totales[f.estado].cantidad++;
    totales[f.estado].importe = redondear(
      totales[f.estado].importe + Math.abs(f.movimiento.importe),
    );
  }
  return { filas, pendientesEnBanco, totales };
}

/** La tarjeta que se paga, según cómo la nombra el banco. */
export function nombreTarjeta(descripcion: string) {
  const d = descripcion.toUpperCase();
  if (/NARANJA/.test(d)) return "Tarjeta Naranja";
  if (/AMEX|AMERICAN/.test(d)) return "American Express";
  if (/MASTER/.test(d)) return "Mastercard";
  if (/CABAL/.test(d)) return "Cabal";
  if (/VISA/.test(d)) return "Visa";
  return "";
}

/** Datos para registrar un movimiento del banco que nadie cargó: CUIT y nombre que trae la descripción. */
export function sugerenciaDesdeBanco(
  m: MovimientoBancario,
  /** CUIT de la propia empresa: el banco lo pone como ordenante y no es la contraparte. */
  propio = "",
): {
  cuit: string;
  nombre: string;
} {
  // En "TRF MO CCDO DIST T - <CUIT>" (Macro) el CUIT es el de quien ordena, o sea el propio.
  const ordenante = /\bCCDO\s+(DIST|MISMO)\b/i.test(m.descripcion);
  const encontrado =
    m.descripcion.match(/\b((?:20|23|24|27|30|33|34)\d{9})\b/)?.[1] ?? "";
  const cuit = ordenante || encontrado === propio ? "" : encontrado;
  // "PAGO DE CHEQUE DE CAMARA": el banco no dice a quién se le dio el cheque.
  if (/\bCHEQUE|\bCHQ\b/i.test(m.descripcion)) return { cuit, nombre: "" };
  // Débito automático de un servicio o seguro: el banco tampoco dice de quién.
  if (/PAG(O|\.)\s*SERV|DEB(ITO)?\.?\s*AUT(OMATICO)?\b|DBCTA/i.test(m.descripcion))
    return { cuit, nombre: "" };
  const nombre = m.descripcion
    .replace(/^(ING\s+)?(TRANSF|TRF|TEF DATANET PR|CREDIN)[:\s]*/i, "")
    .replace(/^(MO\s+)?CCDO\s+(DIST|MISMO)\s+T\b\s*-?\s*/i, "")
    .replace(/^N\/D\s+TRANSF\.?\s+MACRONLINE\s+E-?SET.*$/i, "")
    .replace(/^N\/D\s+DB\s+TRANSF\s+MINORISTA.*$/i, "")
    .replace(/\b\d{5,}\b.*$/, "")
    .replace(/-$/, "")
    .replace(/\s+VAR\b.*$/i, "")
    .trim();
  return { cuit, nombre };
}

const CHEQUES_DIFERIDOS = "2.1.01.003";

/**
 * Cada cheque que paga el banco cancela un cheque emitido: el registrado por el mismo importe o,
 * por orden de fecha, los que venían del ejercicio anterior. Si no hay ninguno, no se sabe a quién
 * se le dio el cheque y queda sin registrar, para registrarlo como pago al proveedor.
 */
function revisarCheques(
  filas: FilaConciliacion[],
  movimientos: Movimiento[],
  iniciales: number,
) {
  const emitidos = movimientos.filter(
    (m) =>
      m.medio === "cheque" && m.tipo !== "cobro" && m.estado !== "observado",
  );
  const usados = new Set<string>();
  let restante = Math.max(0, iniciales);
  const cheques = filas
    .filter(
      (f) =>
        f.estado === "automatico" &&
        f.clasificacion.cuenta === CHEQUES_DIFERIDOS &&
        f.movimiento.importe < 0,
    )
    .sort((a, b) => a.movimiento.fecha.localeCompare(b.movimiento.fecha));
  for (const f of cheques) {
    const importe = Math.abs(f.movimiento.importe);
    const emitido = emitidos.find(
      (e) =>
        !usados.has(e.id) &&
        Math.abs(e.importe - importe) <= 0.01 &&
        e.fecha <= f.movimiento.fecha,
    );
    if (emitido) {
      usados.add(emitido.id);
      f.clasificacion = {
        ...f.clasificacion,
        concepto: `Pago del cheque dado a ${emitido.contraparte || "proveedor"} el ${emitido.fecha.split("-").reverse().join("/")}`,
      };
      continue;
    }
    if (restante >= importe - 0.01) {
      restante = redondear(restante - importe);
      f.clasificacion = {
        ...f.clasificacion,
        concepto: "Pago de cheque emitido en el ejercicio anterior",
      };
      continue;
    }
    f.estado = "sin_registrar";
    f.clasificacion = {
      ...f.clasificacion,
      concepto:
        "Pago de cheque: no hay cheque registrado por este importe (¿a qué proveedor se le dio?)",
      cuenta: null,
      nombreCuenta: null,
      automatica: false,
    };
  }
}
