"use client";

import {
  cuentasEfectivas,
  esHonorario,
  grupoDe,
} from "@/lib/contabilidad/cuentas-proveedor";
import { Mensajes } from "@/components/mensajes/Mensajes";
import { Marca } from "@/components/Marca";
import { CajaDiaria } from "@/components/caja/CajaDiaria";
import { CuentasBancarias } from "@/components/cuentas-bancarias/CuentasBancarias";
import type { CuentaBancaria } from "@/lib/cuentas-bancarias/cuentas";
import {
  Contabilidad,
  MENU_CONTABLE,
  type VistaContable,
} from "@/components/contabilidad/Contabilidad";
import { Inventarios } from "@/components/inventarios/Inventarios";
import {
  type EntradaMenu,
  type ItemMenu,
  MenuPrincipal,
} from "@/components/importador/MenuPrincipal";
import { BarraInferior } from "@/components/importador/BarraInferior";
import { AlertasCliente } from "@/components/planes/AlertasCliente";
import { PlanesPago } from "@/components/planes/PlanesPago";
import { type PlanPago, vencimientos } from "@/lib/vencimientos/vencimientos";
import {
  CobrarPagar,
  type PedidoCobroPago,
} from "@/components/movimientos/CobrarPagar";
import type { Inventario } from "@/lib/inventarios/inventarios";
import { Monotributo } from "@/components/monotributo/Monotributo";
import { esMonotributo } from "@/lib/monotributo/monotributo";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Empresa, Repositorio } from "@/lib/datos/repositorio";
import { Bancos } from "@/components/bancos/Bancos";
import { AsignacionUnidades } from "@/components/unidades/AsignacionUnidades";
import { UnidadesEmpresa } from "@/components/empresas/UnidadesEmpresa";
import {
  type ConfigUnidades,
  SIN_UNIDADES,
  unidadDeCompra,
  unidadDeVenta,
} from "@/lib/unidades/unidades";
import { type Alertas, Tablero } from "@/components/tablero/Tablero";
import {
  conciliarResumen,
  sugerenciaDesdeBanco,
  type FilaConciliacion,
} from "@/lib/bancos/conciliacion";
import { claveMovimiento } from "@/lib/bancos/consultas";
import {
  consolidar,
  mismoResumen,
  type ResumenCargado,
} from "@/lib/bancos/resumenes";
import type { ResumenBancario } from "@/lib/bancos/tipos";
import { type Asiento, generarDiario } from "@/lib/contabilidad/diario";
import type { SaldosIniciales } from "@/lib/contabilidad/indicadores";
import {
  CuentasCorrientes,
  type PagoSinIdentificar,
} from "@/components/cuentas/CuentasCorrientes";
import {
  cuentasCorrientes,
  normalizarNombre,
} from "@/lib/cuentas/cuenta-corriente";
import {
  CONSUMIDOR_FINAL,
  type Contraparte,
  Movimientos,
} from "@/components/movimientos/Movimientos";
import { type TicketCargado, Tickets } from "@/components/tickets/Tickets";
import type { Comprobante, Reparto } from "@/lib/arca/tipos";
import type { Movimiento } from "@/lib/movimientos/tipos";
import { LibroIva } from "./LibroIva";
import { PanelLiquidacion } from "./PanelLiquidacion";
import { PanelIibb } from "./PanelIibb";
import { resumenDdjj, SubirDdjj } from "./SubirDdjj";
import { PanelQuebrantos } from "./PanelQuebrantos";
import { INDICES_FACPCE, type Indices } from "@/lib/inflacion/indices";
import type { DdjjGanancias, DdjjLeida } from "@/lib/ddjj/leer-ddjj";
import {
  asientoGanancias,
  asientoIibb,
  asientoLiquidacionIva,
  type DatosIibb,
  encadenarIibb,
} from "@/lib/impuestos/asientos";
import { TablaDeducciones } from "./TablaDeducciones";
import { ZonaArchivo } from "./ZonaArchivo";
import { type ArchivoDeducciones, ZonaDeducciones } from "./ZonaDeducciones";
import {
  type Deduccion,
  deduccionesIibb,
  deduccionesIva,
} from "@/lib/arca/retenciones";
import { compararImportacion } from "@/lib/arca/duplicados";
import type { ResultadoImportacion } from "@/lib/arca/tipos";
import {
  comprobantesDelPeriodo,
  encadenarIva,
  type LiquidacionGuardada,
} from "@/lib/iva/liquidacion";
import { nombrePeriodo } from "@/lib/formato";
import { OrdenesTrabajo } from "@/components/ordenes/OrdenesTrabajo";
import { CargarComprobante } from "./CargarComprobante";
import { CuentasProveedores } from "./CuentasProveedores";
import { ConsultasCliente } from "@/components/bancos/ConsultasCliente";
import type { ConsultaBanco } from "@/lib/bancos/consultas";
import { type LectorTicket, leerConServidor } from "@/lib/tickets/lector";
import {
  claveComprobante,
  revisarTicket,
  ticketAComprobante,
} from "@/lib/tickets/validar";

type Seccion =
  | "inicio"
  | "arca"
  | "bancos"
  | "tickets"
  | "movimientos"
  | "cuentas"
  | "mensajes"
  | "contabilidad"
  | "caja"
  | "inventarios"
  | "cuentasBancarias"
  | "planes"
  | "unidades"
  | "ordenes";

// Saldos del último balance de la empresa de ejemplo (al 31/08/2026). El banco coincide con el
// saldo inicial del resumen bancario de ejemplo; los sueldos a pagar son los de agosto.
const SALDOS_EJEMPLO: SaldosIniciales = {
  fecha: "2026-08-31",
  saldos: {
    "1.1.01.001": 1200000,
    "1.1.01.006": 450000,
    "1.1.05.001": 6500000,
    "1.2.05.008": 9000000,
    "1.2.05.009": 1800000,
    "2.1.01.001": 1200000,
    "2.1.02.002": 2500000,
    "2.1.03.001": 850000,
    "2.1.03.005": 400000,
    "3.1.01.001": 5000000,
    "3.2.02.001": 5400000,
  },
};

function titulo(texto: string) {
  return texto
    .toLowerCase()
    .replace(/(^|\s)\S/g, (l) => l.toUpperCase())
    .replace(/\b(Sa|Srl|Sas|Saic)\b/g, (s) => s.toUpperCase())
    .replace(/ (De|Del|La|Las|Los|Y) /g, (s) => s.toLowerCase());
}

function hoyIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Clientes o proveedores distintos de una lista de comprobantes, para sugerir al cargar. */
function contrapartes(comprobantes: Comprobante[]): Contraparte[] {
  const vistas = new Map<string, Contraparte>();
  for (const c of comprobantes) {
    if (c.contraparte && !vistas.has(c.contraparte))
      vistas.set(c.contraparte, {
        nombre: c.contraparte,
        cuit: c.cuitContraparte,
      });
  }
  return [...vistas.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
}

/** Junta listas de clientes o proveedores sin repetir nombres (la primera manda). */
function juntarContrapartes(...listas: Contraparte[][]): Contraparte[] {
  const vistos = new Map<string, Contraparte>();
  for (const l of listas)
    for (const c of l) {
      const k = c.nombre.trim().toLowerCase();
      if (k && !vistos.has(k)) vistos.set(k, c);
    }
  return [...vistos.values()];
}

// Movimientos de ejemplo que coinciden con el resumen bancario de ejemplo.
const MOVIMIENTOS_EJEMPLO: Movimiento[] = [
  {
    id: "ej1",
    tipo: "pago_proveedor",
    fecha: "2026-09-02",
    importe: 31567.04,
    medio: "banco_cc",
    contraparte: "Electricidad Demo",
    cuitContraparte: "",
    nota: "Factura de agosto",
    estado: "aprobado",
  },
  {
    id: "ej2",
    tipo: "cobro",
    fecha: "2026-09-03",
    importe: 380000,
    medio: "banco_cc",
    contraparte: "Cliente Mayorista SA",
    cuitContraparte: "",
    nota: "",
    estado: "enviado",
    retenciones: [],
  },
  {
    id: "ej3",
    tipo: "sueldo",
    fecha: "2026-09-05",
    importe: 850000,
    medio: "efectivo",
    contraparte: "Juan Pérez",
    cuitContraparte: "",
    cuenta: "2.1.03.001",
    periodo: "2026-08",
    nota: "",
    estado: "enviado",
  },
  {
    id: "ej4",
    tipo: "gasto",
    fecha: "2026-09-10",
    importe: 45000,
    medio: "efectivo",
    contraparte: "",
    cuitContraparte: "",
    cuenta: "5.3.01.018",
    conFactura: false,
    nota: "Viáticos viaje a Jujuy",
    estado: "observado",
    observacion: "¿Hay tickets de este viaje? Si los hay, cargalos en Tickets.",
  },
];
type Pestana =
  | "ventas"
  | "compras"
  | "deducciones"
  | "liquidacion"
  | "unidades"
  | "iibb"
  | "ganancias";

async function descargarEjemplo(nombre: string, tipo: string) {
  // El prototipo de un solo archivo trae los ejemplos embebidos en base64.
  const embebido = (globalThis as { __EJEMPLOS__?: Record<string, string> })
    .__EJEMPLOS__?.[nombre];
  if (embebido) {
    return new File(
      [Uint8Array.from(atob(embebido), (c) => c.charCodeAt(0))],
      nombre,
      { type: tipo },
    );
  }
  const respuesta = await fetch(`ejemplos/${nombre}`);
  if (!respuesta.ok) throw new Error(`No se pudo cargar ${nombre}`);
  return new File([await respuesta.blob()], nombre, { type: tipo });
}

/** Con base de datos: de qué empresa son los datos, quién está usando la app y dónde se guarda. */
export interface Conexion {
  repo: Repositorio;
  empresa: Empresa;
  rol: "estudio" | "cliente";
  /** Va a la derecha del encabezado: empresa elegida, usuario y salir. */
  encabezado: ReactNode;
  /** El estudio mirando la app como la ve el cliente (rol = "cliente"); con esto vuelve a la suya. */
  salirDeVistaCliente?: () => void;
}

// El cliente ve todo lo de su empresa y también importa ARCA y bancos; lo que lo diferencia del
// estudio es que no aprueba movimientos ni cambia los saldos de inicio.
/** A dónde lleva cada opción del menú. */
interface Destino {
  seccion: Seccion;
  pestana?: Pestana;
  vista?: VistaContable;
}

export function Importador({
  cargarEjemploAlInicio = false,
  lector = leerConServidor,
  sinLector,
  conexion,
}: {
  conexion?: Conexion;
  cargarEjemploAlInicio?: boolean;
  /** Cómo se leen las fotos de tickets: por defecto, la ruta del servidor; null = carga manual. */
  lector?: LectorTicket | null;
  sinLector?: string;
}) {
  const [ventas, setVentas] = useState<ResultadoImportacion | null>(null);
  const [compras, setCompras] = useState<ResultadoImportacion | null>(null);
  const [archivosDeducciones, setArchivosDeducciones] = useState<
    ArchivoDeducciones[]
  >([]);
  const [ejemplos, setEjemplos] = useState<{
    ventas: File;
    compras: File;
    deducciones: File[];
    banco: File;
  } | null>(null);
  const [seccion, setSeccion] = useState<Seccion>(() => {
    try {
      const pedida = sessionStorage.getItem("seccion-al-abrir");
      sessionStorage.removeItem("seccion-al-abrir");
      if (pedida === "mensajes" && conexion) return "mensajes";
    } catch {
      // Sin almacenamiento abre en el inicio.
    }
    return "inicio";
  });
  const [vistaContable, setVistaContable] = useState<VistaContable>("diario");
  const [cobroPago, setCobroPago] = useState<PedidoCobroPago | null>(null);
  const [avisoCobro, setAvisoCobro] = useState<string | null>(null);
  const [empresaMono, setEmpresaMono] = useState<Empresa>(
    conexion?.empresa ?? {
      id: "prototipo",
      razon_social: "tu empresa",
      cuit: "",
      condicion_iva: "Responsable inscripto",
    },
  );
  // Si se edita la ficha del cliente (por ejemplo, el régimen de Ingresos Brutos), se toma al momento.
  const empresaConexion = conexion?.empresa;
  useEffect(() => {
    if (empresaConexion) setEmpresaMono(empresaConexion);
  }, [empresaConexion]);
  const esMono = esMonotributo(empresaMono.condicion_iva);
  const [acreditaciones, setAcreditaciones] = useState<
    { fecha: string; importe: number }[]
  >([]);
  const esEstudio = conexion?.rol !== "cliente";
  const ir = (d: Destino) => {
    setSeccion(d.seccion);
    if (d.pestana) setPestana(d.pestana);
    if (d.vista) setVistaContable(d.vista);
    window.scrollTo({ top: 0 });
  };
  const [resumenes, setResumenes] = useState<ResumenCargado[]>([]);
  // Todos los resúmenes (varios bancos y meses) juntos, para conciliar y para la contabilidad.
  const resumenBanco = useMemo(() => consolidar(resumenes), [resumenes]);
  const [iniciales, setIniciales] = useState<SaldosIniciales>({
    fecha: "",
    saldos: {},
  });
  const [periodoElegido, setPeriodoElegido] = useState<string | null>(null);
  const [pestana, setPestana] = useState<Pestana>("ventas");
  const [ivaGuardadas, setIvaGuardadas] = useState<
    Record<string, LiquidacionGuardada>
  >({});
  // Un temporizador por mes: guardar un mes no cancela lo pendiente de otro.
  const temporizadorIva = useRef<Record<string, ReturnType<typeof setTimeout>>>(
    {},
  );
  const temporizadorIibb = useRef<
    Record<string, ReturnType<typeof setTimeout>>
  >({});
  const [tickets, setTickets] = useState<TicketCargado[]>([]);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [manuales, setManuales] = useState<Asiento[]>([]);
  const [ganancias, setGanancias] = useState<Record<string, DdjjGanancias>>({});
  const [quebrantosManuales, setQuebrantosManuales] = useState<
    Record<string, number>
  >({});
  const [indicesIpc, setIndicesIpc] = useState<Indices>(INDICES_FACPCE);
  const [menuMovil, setMenuMovil] = useState(false);
  const [consultasBanco, setConsultasBanco] = useState<ConsultaBanco[]>([]);
  /** Cuenta de gasto de cada proveedor (CUIT → cuenta). */
  const [cuentasProv, setCuentasProv] = useState<Record<string, string>>({});
  const [propias, setPropias] = useState<{
    clientes: Contraparte[];
    proveedores: Contraparte[];
  }>({ clientes: [], proveedores: [] });
  const [avisoImportacion, setAvisoImportacion] = useState<string | null>(null);
  /** Carga a mano de un comprobante (ventas o compras) y tickets dentro de Compras. */
  const [cargaManual, setCargaManual] = useState<"ventas" | "compras" | null>(
    null,
  );
  const [ticketsEnCompras, setTicketsEnCompras] = useState(false);
  const [iibbGuardadas, setIibbGuardadas] = useState<Record<string, DatosIibb>>(
    {},
  );
  const [inventarios, setInventarios] = useState<Inventario[]>([]);
  const [cuentasBancarias, setCuentasBancarias] = useState<CuentaBancaria[]>(
    [],
  );
  const [planes, setPlanes] = useState<PlanPago[]>([]);
  const [unidades, setUnidades] = useState<ConfigUnidades>(SIN_UNIDADES);
  const unidadesConOrdenes = unidades.unidades.filter((u) => u.ordenesTrabajo);
  const [cuitElegido, setCuitElegido] = useState<string | null>(null);
  const cuitCliente =
    cuitElegido ??
    conexion?.empresa.cuit ??
    compras?.cuitTitular ??
    ventas?.cuitTitular ??
    "";

  // --- Base de datos ---------------------------------------------------------------------------
  const [cargando, setCargando] = useState(Boolean(conexion));
  const [noLeidos, setNoLeidos] = useState(0);
  const [errorDatos, setErrorDatos] = useState<string | null>(null);
  const repo = conexion?.repo;
  const empresaId = conexion?.empresa.id;
  const condicionIva = conexion?.empresa.condicion_iva ?? "";

  const comoResultado = useCallback(
    (
      operacion: "ventas" | "compras",
      comprobantes: Comprobante[],
      archivo?: ResultadoImportacion | null,
    ): ResultadoImportacion | null =>
      comprobantes.length === 0 && !archivo
        ? null
        : {
            operacion,
            formato: "detallado",
            cuitTitular: conexion?.empresa.cuit ?? null,
            comprobantes,
            errores: archivo?.errores ?? [],
            avisos: archivo?.avisos ?? [],
          },
    [conexion?.empresa.cuit],
  );

  const recargar = useCallback(
    async (ultimoArchivo?: {
      operacion: "ventas" | "compras";
      resultado: ResultadoImportacion;
    }) => {
      if (!repo || !empresaId) return;
      try {
        const d = await repo.cargar(empresaId);
        setVentas(
          comoResultado(
            "ventas",
            d.ventas,
            ultimoArchivo?.operacion === "ventas"
              ? ultimoArchivo.resultado
              : null,
          ),
        );
        setCompras(
          comoResultado(
            "compras",
            d.compras,
            ultimoArchivo?.operacion === "compras"
              ? ultimoArchivo.resultado
              : null,
          ),
        );
        setMovimientos(d.movimientos);
        setManuales(await repo.asientosManuales(empresaId));
        setInventarios(await repo.inventarios(empresaId));
        setIvaGuardadas(await repo.liquidacionesIva(empresaId));
        setIibbGuardadas(
          await repo.liquidacionesIibb(empresaId).catch(() => ({})),
        );
        setConsultasBanco(await repo.consultasBanco(empresaId).catch(() => []));
        setCuentasProv(
          await repo.cuentasProveedor(empresaId).catch(() => ({})),
        );
        setPropias(
          await repo
            .contrapartes(empresaId)
            .catch(() => ({ clientes: [], proveedores: [] })),
        );
        setGanancias(
          await repo
            .declaraciones<DdjjGanancias>(empresaId, "ganancias")
            .catch(() => ({})),
        );
        setQuebrantosManuales(
          Object.fromEntries(
            Object.entries(
              await repo
                .declaraciones<{ importe: number }>(empresaId, "quebranto")
                .catch(() => ({})),
            ).map(([k, v]) => [k, v.importe]),
          ),
        );
        repo.indices().then(setIndicesIpc, () => {});
        setCuentasBancarias(await repo.cuentasBancarias(empresaId));
        setPlanes((await repo.planesPago(empresaId))[empresaId] ?? []);
        if (esMonotributo(condicionIva)) {
          const d = new Date();
          d.setMonth(d.getMonth() - 24);
          setAcreditaciones(
            await repo.acreditacionesBanco(
              empresaId,
              d.toISOString().slice(0, 10),
            ),
          );
        }
        setTickets(d.tickets);
        setArchivosDeducciones(
          d.archivosDeducciones.map((a) => ({
            id: a.id,
            nombre: a.nombre,
            resultado: {
              origen: a.origen,
              deducciones: a.deducciones,
              errores: [],
            },
          })),
        );
        setIniciales(d.saldos);
        setUnidades(d.unidades);
        setResumenes(d.resumenes);
      } catch (e) {
        setErrorDatos(e instanceof Error ? e.message : String(e));
      } finally {
        setCargando(false);
      }
    },
    [repo, empresaId, comoResultado, condicionIva],
  );

  useEffect(() => {
    recargar();
  }, [recargar]);

  /** Guarda en segundo plano; si falla, avisa y vuelve a leer lo que quedó en la base. */
  const guardar = (accion: () => Promise<unknown>) => {
    if (!repo) return;
    accion().catch((e) => {
      setErrorDatos(e instanceof Error ? e.message : String(e));
      recargar();
    });
  };

  const importarComprobantes =
    (operacion: "ventas" | "compras") =>
    (r: ResultadoImportacion | null, nombre?: string) => {
      if (!r) setAvisoImportacion(null);
      else {
        const actuales =
          (operacion === "ventas" ? ventas : compras)?.comprobantes ?? [];
        const cmp = compararImportacion(actuales, r.comprobantes);
        r = { ...r, comprobantes: cmp.unicos };
        const partes = [
          `${cmp.nuevos} ${cmp.nuevos === 1 ? "comprobante nuevo" : "comprobantes nuevos"}`,
        ];
        if (cmp.yaEstaban)
          partes.push(
            `${cmp.yaEstaban} ya ${cmp.yaEstaban === 1 ? "estaba cargado" : "estaban cargados"} (no se duplicaron)`,
          );
        if (cmp.repetidosEnArchivo)
          partes.push(
            `${cmp.repetidosEnArchivo} ${cmp.repetidosEnArchivo === 1 ? "venía repetido" : "venían repetidos"} en el mismo archivo (se tomó una sola vez)`,
          );
        setAvisoImportacion(
          `${operacion === "ventas" ? "Ventas" : "Compras"}: ${partes.join(", ")}.`,
        );
      }
      if (!repo || !empresaId || !r)
        return operacion === "ventas" ? setVentas(r) : setCompras(r);
      const resultado = r;
      guardar(async () => {
        await repo.guardarComprobantes(
          empresaId,
          operacion,
          resultado.comprobantes,
          nombre ?? "archivo",
        );
        await recargar({ operacion, resultado });
      });
    };

  const actualizarDeducciones = (siguientes: ArchivoDeducciones[]) => {
    const anteriores = archivosDeducciones;
    setArchivosDeducciones(siguientes);
    if (!repo || !empresaId) return;
    const quitados = anteriores.filter(
      (a) => a.id && !siguientes.some((n) => n.id === a.id),
    );
    const nuevos = siguientes.filter((a) => !a.id && !anteriores.includes(a));
    guardar(async () => {
      for (const a of quitados) await repo.borrarArchivo(a.id!);
      for (const a of nuevos)
        await repo.guardarDeducciones(
          empresaId,
          a.nombre,
          a.resultado.origen,
          a.resultado.deducciones,
        );
      if (nuevos.length) await recargar();
    });
  };

  const actualizarMovimientos = (siguientes: Movimiento[]) => {
    const anteriores = new Map(
      movimientos.map((m) => [m.id, JSON.stringify(m)]),
    );
    setMovimientos(siguientes);
    const cambiados = siguientes.filter(
      (m) => anteriores.get(m.id) !== JSON.stringify(m),
    );
    const quedan = new Set(siguientes.map((m) => m.id));
    const quitados = movimientos
      .filter((m) => !quedan.has(m.id))
      .map((m) => m.id);
    if (empresaId && (cambiados.length || quitados.length))
      guardar(async () => {
        if (quitados.length) await repo!.borrarMovimientos(quitados);
        if (cambiados.length)
          await repo!.guardarMovimientos(empresaId, cambiados);
      });
  };

  const actualizarTickets = (siguientes: TicketCargado[]) => {
    const anteriores = new Map(tickets.map((t) => [t.id, JSON.stringify(t)]));
    setTickets(siguientes);
    if (!repo || !empresaId) return;
    const cambiados = siguientes.filter(
      (t) => anteriores.get(t.id) !== JSON.stringify(t),
    );
    const quitados = tickets.filter(
      (t) => !siguientes.some((n) => n.id === t.id),
    );
    guardar(async () => {
      for (const t of cambiados) {
        // Solo se sube la foto la primera vez (las nuevas son locales, "blob:").
        const foto = t.foto.startsWith("blob:")
          ? await (await fetch(t.foto)).blob()
          : null;
        await repo.guardarTicket(empresaId, t, foto);
      }
      for (const t of quitados) await repo.borrarTicket(t.id);
    });
  };

  // Los saldos de inicio se guardan un momento después de dejar de escribir.
  const esperaSaldos = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actualizarIniciales = (s: SaldosIniciales) => {
    setIniciales(s);
    if (!repo || !empresaId) return;
    if (esperaSaldos.current) clearTimeout(esperaSaldos.current);
    esperaSaldos.current = setTimeout(
      () => guardar(() => repo.guardarSaldos(empresaId, s)),
      800,
    );
  };

  /** Agrega resúmenes; si uno ya estaba (mismo banco, cuentas y período), lo reemplaza. */
  const agregarResumenes = async (
    nuevos: { resumen: ResumenBancario; nombre: string }[],
  ) => {
    let lista = [...resumenes];
    for (const n of nuevos) {
      const anterior = lista.find((x) => mismoResumen(x.resumen, n.resumen));
      lista = lista.filter((x) => x !== anterior);
      let id: string | undefined;
      if (repo && empresaId) {
        try {
          if (anterior?.id) await repo.borrarResumen(anterior.id);
          id = await repo.guardarResumen(empresaId, n.resumen, n.nombre);
        } catch (e) {
          setErrorDatos(e instanceof Error ? e.message : String(e));
        }
      }
      lista.push({ id, nombre: n.nombre, resumen: n.resumen });
    }
    setResumenes(lista);
  };
  const quitarResumen = async (r: ResumenCargado) => {
    if (repo && r.id) {
      try {
        await repo.borrarResumen(r.id);
      } catch (e) {
        setErrorDatos(e instanceof Error ? e.message : String(e));
        return;
      }
    }
    setResumenes((lista) => lista.filter((x) => x !== r));
  };

  // Los tickets que el cliente cargó y todavía no aparecen en Mis Comprobantes recibidos.
  const ticketsPendientes = useMemo(() => {
    const enArca = new Set((compras?.comprobantes ?? []).map(claveComprobante));
    return tickets
      .map((t, i) => ({
        ...ticketAComprobante(
          revisarTicket(t.datos, cuitCliente || null),
          100000 + i,
        ),
        unidad: t.unidad ?? null,
      }))
      .filter((c) => !enArca.has(claveComprobante(c)))
      .map((c) => ({
        ...c,
        advertencias: [
          "Ticket cargado por el cliente, todavía no figura en ARCA.",
          ...c.advertencias,
        ],
      }));
  }, [tickets, compras, cuitCliente]);

  const fechaCorte = hoyIso();
  const ctasClientes = useMemo(
    () =>
      cuentasCorrientes(
        "cliente",
        ventas?.comprobantes ?? [],
        movimientos,
        fechaCorte,
      ),
    [ventas, movimientos, fechaCorte],
  );
  const ctasProveedores = useMemo(
    () =>
      cuentasCorrientes(
        "proveedor",
        [...(compras?.comprobantes ?? []), ...ticketsPendientes],
        movimientos,
        fechaCorte,
        (c) => (c.fila >= 100000 ? "Ticket" : "ARCA"),
      ),
    [compras, ticketsPendientes, movimientos, fechaCorte],
  );
  // Los que facturan honorarios (profesionales, directores) se muestran aparte de los proveedores.
  // Los gastos y servicios (luz, seguros, Consejo...) también aparte; los bancos no van en ninguna
  // lista: sus comisiones ya las registra el resumen bancario.
  const { ctasSoloProveedores, ctasHonorarios, ctasGastos, esDeHonorarios } =
    useMemo(() => {
      const efectivas = cuentasEfectivas(
        cuentasProv,
        movimientos,
        compras?.comprobantes ?? [],
      );
      const de = (g: ReturnType<typeof grupoDe>) => (c: { cuit: string }) =>
        grupoDe(efectivas[c.cuit]) === g;
      return {
        ctasSoloProveedores: ctasProveedores.filter(de("proveedor")),
        ctasHonorarios: ctasProveedores.filter(de("honorarios")),
        ctasGastos: ctasProveedores.filter(de("gastos")),
        esDeHonorarios: (cuit: string) => esHonorario(efectivas[cuit]),
      };
    }, [ctasProveedores, cuentasProv, movimientos, compras]);
  // Las cuentas corrientes se arman con lo documentado en ARCA: un nombre sin ningún comprobante
  // (lo que el cliente anota en su planilla de caja) no es un cliente ni un proveedor.
  const conArca = (c: { items: { origen: string }[] }) =>
    c.items.some((i) => i.origen === "ARCA" || i.origen === "Ticket");
  // Clientes y proveedores por CUIT, para reconocerlos en el resumen del banco.
  const conocidos = useMemo(() => {
    const porCuit = (comprobantes: Comprobante[]) =>
      new Map(
        comprobantes
          .filter((c) => c.cuitContraparte.length === 11)
          .map((c) => [c.cuitContraparte, c.contraparte || c.cuitContraparte]),
      );
    return {
      clientes: porCuit(ventas?.comprobantes ?? []),
      proveedores: porCuit([
        ...(compras?.comprobantes ?? []),
        ...ticketsPendientes,
      ]),
    };
  }, [ventas, compras, ticketsPendientes]);
  const conciliacion = useMemo(
    () =>
      resumenBanco
        ? conciliarResumen(
            resumenBanco,
            movimientos,
            conocidos,
            {
              ventas: ventas?.comprobantes ?? [],
              compras: [...(compras?.comprobantes ?? []), ...ticketsPendientes],
            },
            {
              chequesIniciales: iniciales.fecha
                ? Math.abs(iniciales.saldos["2.1.01.003"] ?? 0)
                : undefined,
            },
          )
        : null,
    [
      resumenBanco,
      movimientos,
      conocidos,
      ventas,
      compras,
      ticketsPendientes,
      iniciales,
    ],
  );
  // Pagos sin proveedor: los registrados con el nombre del banco y los débitos del banco sin
  // registrar en los que el banco no dice a quién se pagó (cheques, transferencias de Macro).
  const sinProveedor = useMemo(() => {
    const delBanco = new Map<string, FilaConciliacion>();
    const lista: PagoSinIdentificar[] = movimientos
      .filter(
        (m) =>
          m.estado !== "observado" &&
          !m.imputacion &&
          ["pago_proveedor", "gasto", "cobro"].includes(m.tipo) &&
          (/\bCCDO\b|MACRONLINE|TRANSF MINORISTA|^N\/D\b/i.test(
            m.contraparte,
          ) ||
            (!!cuitCliente && m.cuitContraparte === cuitCliente)),
      )
      .map((m) => ({
        id: m.id,
        fecha: m.fecha,
        importe: m.importe,
        tipo: m.tipo,
        descripcion: m.nota || m.contraparte,
      }));
    for (const f of conciliacion?.filas ?? []) {
      if (f.estado !== "sin_registrar") continue;
      const entra = f.movimiento.importe > 0;
      const s = sugerenciaDesdeBanco(f.movimiento, cuitCliente);
      // Cobros: los de empresas que no son clientes conocidos. Pagos: los que no dicen a quién.
      if (entra ? !s.cuit : s.cuit || s.nombre) continue;
      const id = `banco:${claveMovimiento(f.movimiento, f.cuenta)}`;
      delBanco.set(id, f);
      lista.push({
        id,
        fecha: f.movimiento.fecha,
        importe: Math.abs(f.movimiento.importe),
        tipo: entra ? "banco_cobro" : "banco",
        descripcion: f.movimiento.descripcion,
      });
    }
    // Pagos a nombres que no tienen ninguna factura (por eso dan saldo a favor): se asignan al
    // proveedor que corresponde o se pasan a compra sin factura.
    const grupos = new Map<string, string[]>();
    const yaListados = new Set(lista.map((x) => x.id));
    for (const c of ctasSoloProveedores) {
      if (c.saldo > -1 || c.items.some((i) => i.cargo > 0)) continue;
      if (c.cuit && c.cuit === cuitCliente) continue;
      const ids = movimientos
        .filter(
          (m) =>
            m.estado !== "observado" &&
            !m.imputacion &&
            !yaListados.has(m.id) &&
            (m.tipo === "pago_proveedor" ||
              (m.tipo === "gasto" && m.conFactura)) &&
            (c.cuit
              ? m.cuitContraparte === c.cuit
              : m.cuitContraparte.length !== 11 &&
                `nombre:${normalizarNombre(m.contraparte)}` === c.clave),
        )
        .map((m) => m.id);
      if (!ids.length) continue;
      const id = `grupo:${c.clave}`;
      grupos.set(id, ids);
      lista.push({
        id,
        fecha: c.items[c.items.length - 1]?.fecha ?? "",
        importe: -c.saldo,
        tipo: "sin_factura",
        descripcion: `${c.nombre} · ${ids.length === 1 ? "1 pago" : `${ids.length} pagos`} sin ninguna factura`,
      });
    }
    lista.sort((x, y) => x.fecha.localeCompare(y.fecha));
    return { lista, delBanco, grupos };
  }, [movimientos, conciliacion, cuitCliente, ctasSoloProveedores]);
  const deducciones = useMemo(
    () => archivosDeducciones.flatMap((a) => a.resultado.deducciones),
    [archivosDeducciones],
  );

  // Períodos presentes en los archivos, del más reciente al más viejo. Por defecto se muestra
  // el que tiene más comprobantes (el archivo suele traer algún comprobante suelto de otro mes).
  const { periodos, principal } = useMemo(() => {
    const cantidad = new Map<string, number>();
    for (const c of [
      ...(ventas?.comprobantes ?? []),
      ...(compras?.comprobantes ?? []),
      ...ticketsPendientes,
    ]) {
      cantidad.set(c.periodo, (cantidad.get(c.periodo) ?? 0) + 1);
    }
    const masComprobantes = [...cantidad.keys()].reduce<string | undefined>(
      (m, p) => (m && cantidad.get(m)! >= cantidad.get(p)! ? m : p),
      undefined,
    );
    const lista = [
      ...new Set([
        ...cantidad.keys(),
        ...deducciones.map((d) => d.periodo),
        ...Object.keys(ivaGuardadas),
        ...Object.keys(iibbGuardadas),
      ]),
    ]
      .sort()
      .reverse();
    // Desde el último mes con datos hasta el mes actual también se listan, aunque estén vacíos,
    // para poder abrirlos (cargar a mano, ver la liquidación del mes que todavía no se importó).
    const actual = new Date().toLocaleDateString("en-CA").slice(0, 7);
    if (lista.length && lista[0] < actual) {
      let [a, m] = lista[0].split("-").map(Number);
      const faltan: string[] = [];
      while (faltan.length < 24) {
        m += 1;
        if (m > 12) {
          m = 1;
          a += 1;
        }
        const p = `${a}-${String(m).padStart(2, "0")}`;
        if (p > actual) break;
        faltan.push(p);
      }
      lista.unshift(...faltan.reverse());
    }
    return { periodos: lista, principal: masComprobantes ?? lista[0] };
  }, [
    ventas,
    compras,
    deducciones,
    ticketsPendientes,
    ivaGuardadas,
    iibbGuardadas,
  ]);
  const periodo =
    periodoElegido && periodos.includes(periodoElegido)
      ? periodoElegido
      : principal;

  const ventasPeriodo = periodo
    ? comprobantesDelPeriodo(ventas?.comprobantes ?? [], periodo)
    : [];
  const comprasPeriodo = periodo
    ? comprobantesDelPeriodo(
        [...(compras?.comprobantes ?? []), ...ticketsPendientes],
        periodo,
      )
    : [];
  const ivaDesdeArchivos =
    periodo && archivosDeducciones.length > 0
      ? deduccionesIva(deducciones, periodo)
      : null;

  // Liquidación de IVA encadenada: cada mes arrastra los saldos a favor del anterior.
  const cadenaIva = useMemo(
    () =>
      encadenarIva(
        periodos,
        (p) => ({
          ventas: comprobantesDelPeriodo(ventas?.comprobantes ?? [], p),
          compras: comprobantesDelPeriodo(
            [...(compras?.comprobantes ?? []), ...ticketsPendientes],
            p,
          ),
          desdeArchivos:
            archivosDeducciones.length > 0
              ? deduccionesIva(deducciones, p)
              : null,
        }),
        ivaGuardadas,
      ),
    [
      periodos,
      ventas,
      compras,
      ticketsPendientes,
      archivosDeducciones,
      deducciones,
      ivaGuardadas,
    ],
  );
  const proximosEmpresa = useMemo(() => {
    if (!conexion) return [];
    const d = new Date();
    const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const hasta = new Date(d.getTime() + 45 * 864e5).toISOString().slice(0, 10);
    return vencimientos([empresaMono], hoy, hasta, {
      [empresaMono.id]: planes,
    }).lista;
  }, [conexion, empresaMono, planes]);

  const cadenaIibb = useMemo(
    () => encadenarIibb(iibbGuardadas),
    [iibbGuardadas],
  );

  const asientos = useMemo(() => {
    const cuentaBanco = new Map(
      resumenBanco?.cuentas.map((c) => [
        c.numero,
        /AHORRO/i.test(c.tipo) ? "1.1.01.007" : "1.1.01.006",
      ]),
    );
    return generarDiario({
      ventas: ventas?.comprobantes ?? [],
      compras: [...(compras?.comprobantes ?? []), ...ticketsPendientes],
      movimientos,
      banco: (conciliacion?.filas ?? []).map((fila) => ({
        fila,
        cuentaBanco: cuentaBanco.get(fila.cuenta) ?? "1.1.01.006",
      })),
      unidades,
      manuales,
      cuentasProveedor: cuentasProv,
      impuestos: esMono
        ? []
        : [
            ...[...cadenaIva.values()].map(asientoLiquidacionIva),
            ...[...cadenaIibb.values()].map(asientoIibb),
            ...Object.values(ganancias).map(asientoGanancias),
          ].filter((a): a is Asiento => a !== null),
    });
  }, [
    esMono,
    cadenaIva,
    cadenaIibb,
    ganancias,
    manuales,
    unidades,
    ventas,
    compras,
    ticketsPendientes,
    movimientos,
    conciliacion,
    resumenBanco,
    cuentasProv,
  ]);
  const alertas: Alertas = {
    observados: movimientos.filter((m) => m.estado === "observado").length,
    sinAprobar: movimientos.filter((m) => m.estado === "enviado").length,
    cobrosVencidos: ctasClientes
      .flatMap((c) => c.pendientes)
      .filter((p) => p.dias > 60)
      .reduce(
        (t, p) => ({
          cantidad: t.cantidad + 1,
          importe: t.importe + p.pendiente,
        }),
        { cantidad: 0, importe: 0 },
      ),
    bancoSinRegistrar: conciliacion?.totales.sin_registrar.cantidad ?? 0,
    bancoSugeridos: conciliacion?.totales.sugerido.cantidad ?? 0,
    ticketsPendientes: ticketsPendientes.length,
    banco:
      resumenBanco?.hasta && conciliacion
        ? {
            hasta: resumenBanco.hasta,
            saldo: resumenBanco.cuentas
              .filter((c) => c.moneda === "ARS")
              .reduce((t, c) => t + (c.saldoFinal ?? 0), 0),
            sinRegistrar: conciliacion.filas
              .filter(
                (f) => f.estado === "sin_registrar" || f.estado === "sugerido",
              )
              .reduce((t, f) => t + f.movimiento.importe, 0),
          }
        : undefined,
  };
  const empresa = conexion
    ? conexion.empresa.razon_social
    : resumenBanco?.titular
      ? titulo(resumenBanco.titular)
      : "tu empresa";
  const empresaDatos: Empresa = conexion?.empresa ?? {
    id: "prototipo",
    razon_social: empresa,
    cuit: cuitCliente,
    condicion_iva: "Responsable inscripto",
  };

  const registrarDesdeBanco = (registrados: Movimiento[]) => {
    // Lo que identifica el cliente desde el banco lo revisa el estudio, como cualquier otro movimiento.
    const nuevos =
      conexion?.rol === "cliente"
        ? registrados.map((m) => ({
            ...m,
            estado: "enviado" as const,
            origen: "cliente" as const,
          }))
        : registrados;
    const ids = new Set(nuevos.map((m) => m.id));
    actualizarMovimientos(
      [...movimientos.filter((m) => !ids.has(m.id)), ...nuevos].sort((a, b) =>
        b.fecha.localeCompare(a.fecha),
      ),
    );
  };

  const ivaPeriodo = periodo ? cadenaIva.get(periodo) : undefined;
  // Lo último guardado, para que varias DDJJ subidas juntas no se pisen entre sí.
  const ultimasIva = useRef(ivaGuardadas);
  ultimasIva.current = ivaGuardadas;
  const ultimasIibb = useRef(iibbGuardadas);
  ultimasIibb.current = iibbGuardadas;
  const guardarIibb = (p: string, d: DatosIibb | null) => {
    const n = { ...ultimasIibb.current };
    if (d) n[p] = d;
    else delete n[p];
    ultimasIibb.current = n;
    setIibbGuardadas((actual) => {
      const nuevo = { ...actual };
      if (d) nuevo[p] = d;
      else delete nuevo[p];
      return nuevo;
    });
    if (!repo || !empresaId) return;
    clearTimeout(temporizadorIibb.current[p]);
    temporizadorIibb.current[p] = setTimeout(() => {
      repo
        .guardarLiquidacionIibb(empresaId, p, d)
        .catch((e) =>
          setErrorDatos(e instanceof Error ? e.message : String(e)),
        );
    }, 600);
  };
  const guardarIva = (p: string, g: LiquidacionGuardada) => {
    ultimasIva.current = { ...ultimasIva.current, [p]: g };
    setIvaGuardadas((actual) => ({ ...actual, [p]: g }));
    if (!repo || !empresaId) return;
    clearTimeout(temporizadorIva.current[p]);
    temporizadorIva.current[p] = setTimeout(() => {
      repo
        .guardarLiquidacionIva(empresaId, p, g)
        .catch((e) =>
          setErrorDatos(e instanceof Error ? e.message : String(e)),
        );
    }, 700);
  };
  const aplicarDdjj = async (d: DdjjLeida, archivo: string) => {
    if (d.tipo === "ganancias-pj") {
      setGanancias((g) => ({ ...g, [d.ddjj.cierre]: d.ddjj }));
      if (repo && empresaId)
        await repo.guardarDeclaracion(
          empresaId,
          "ganancias",
          d.ddjj.cierre,
          d.ddjj,
          archivo,
        );
      return resumenDdjj(d);
    }
    if (d.tipo === "iibb") {
      guardarIibb(d.periodo, {
        ...ultimasIibb.current[d.periodo],
        ...d.datos,
        // Convenio Multilateral trae las deducciones juntas: se reparten con los archivos.
        ...(d.datos.deduccionesDdjj !== undefined
          ? deduccionesIibb(deducciones, d.periodo)
          : {}),
      });
    } else {
      const g = ultimasIva.current[d.periodo] ?? { manual: {} };
      if (d.tipo === "iva") {
        guardarIva(d.periodo, {
          ...g,
          ddjj: d.ddjj,
          presentada: true,
          resultado: {
            saldoTecnicoAFavor: d.ddjj.saldoTecnicoAFavor,
            saldoLibreDisponibilidad: d.ddjj.saldoLibreDisponibilidad,
            saldoAPagar: d.ddjj.saldoAPagar,
          },
        });
      } else guardarIva(d.periodo, { ...g, libro: d.libro });
    }
    setPeriodoElegido(d.periodo);
    setPestana(d.tipo === "iibb" ? "iibb" : "liquidacion");
    return resumenDdjj(d);
  };

  async function cargarEjemplos() {
    setMovimientos((actuales) =>
      actuales.length ? actuales : MOVIMIENTOS_EJEMPLO,
    );
    setIniciales((actuales) =>
      Object.keys(actuales.saldos).length ? actuales : SALDOS_EJEMPLO,
    );
    setEjemplos({
      ventas: await descargarEjemplo("emitidos-ejemplo.csv", "text/csv"),
      compras: await descargarEjemplo(
        "recibidos-ejemplo.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ),
      deducciones: [
        await descargarEjemplo(
          "mis-retenciones-ejemplo.xls",
          "application/vnd.ms-excel",
        ),
        await descargarEjemplo("sircreb-ejemplo.txt", "text/plain"),
      ],
      banco: await descargarEjemplo(
        "resumen-macro-ejemplo.pdf",
        "application/pdf",
      ),
    });
  }

  useEffect(() => {
    if (cargarEjemploAlInicio) cargarEjemplos();
  }, [cargarEjemploAlInicio]);

  /** Apartado de Impuestos: IVA, Ingresos Brutos (o Convenio) o Ganancias. */
  const apartado: "iva" | "iibb" | "ganancias" =
    pestana === "iibb" ? "iibb" : pestana === "ganancias" ? "ganancias" : "iva";
  const esConvenio =
    empresaMono.iibb_regimen === "Convenio Multilateral" ||
    (!empresaMono.iibb_regimen &&
      (Object.values(iibbGuardadas).some((d) =>
        d.origen?.includes("Convenio"),
      ) ||
        deducciones.some((d) => d.impuesto === "IIBB" && d.jurisdiccion)));
  const nombreIibb = esConvenio ? "Convenio Multilateral" : "Ingresos Brutos";
  const deduccionesDe = (i: Deduccion["impuesto"]) =>
    deducciones.filter((d) => d.impuesto === i);
  const pestanas: [Pestana, string][] = esMono
    ? [
        ["ventas", `Ventas · facturas emitidas (${ventasPeriodo.length})`],
        ["compras", `Compras y gastos (${comprasPeriodo.length})`],
      ]
    : [
        ["ventas", `Libro IVA Ventas (${ventasPeriodo.length})`],
        ["compras", `Libro IVA Compras (${comprasPeriodo.length})`],
        ["deducciones", `Retenciones y percepciones de IVA`],
        ["liquidacion", "Liquidación y DDJJ de IVA"],
        ...(unidades.unidades.length
          ? ([["unidades", "Unidades"]] as [Pestana, string][])
          : []),
      ];

  /** Unidad elegida a mano para una factura de compra (proveedores compartidos). */
  const asignarFactura = (
    c: Comprobante,
    unidadId: string | null,
    reparto: Reparto | null = null,
  ) => {
    const misma = (x: Comprobante) =>
      x.tipoCodigo === c.tipoCodigo &&
      x.puntoVenta === c.puntoVenta &&
      x.numeroDesde === c.numeroDesde &&
      x.cuitContraparte === c.cuitContraparte;
    setCompras((r) =>
      r
        ? {
            ...r,
            comprobantes: r.comprobantes.map((x) =>
              misma(x)
                ? {
                    ...x,
                    unidad: reparto?.length ? null : unidadId,
                    reparto: reparto?.length ? reparto : null,
                  }
                : x,
            ),
          }
        : r,
    );
    if (repo && empresaId)
      guardar(() =>
        repo.asignarUnidadComprobante(
          empresaId,
          "compras",
          c,
          unidadId,
          reparto,
        ),
      );
  };

  const asignarProveedor = (
    cuit: string,
    unidadId: string | null,
    reparto: Reparto | null = null,
  ) => {
    const proveedores = { ...unidades.proveedores };
    const repartos = { ...(unidades.repartos ?? {}) };
    if (unidadId) proveedores[cuit] = unidadId;
    else delete proveedores[cuit];
    if (reparto?.length) repartos[cuit] = reparto;
    else delete repartos[cuit];
    setUnidades({ ...unidades, proveedores, repartos });
    if (empresaId)
      guardar(() => repo!.asignarProveedor(empresaId, cuit, unidadId, reparto));
  };

  const entradasMenu: EntradaMenu<Destino>[] = [
    {
      texto: "Inicio",
      destino: { seccion: "inicio" },
      activo: seccion === "inicio",
    },
    {
      texto: "Impuestos",
      activo:
        (seccion === "arca" && pestana !== "unidades") || seccion === "planes",
      grupos: esMono
        ? [
            [
              "Monotributo",
              [
                {
                  texto: "Categoría, topes y recategorización",
                  destino: { seccion: "inicio" },
                },
              ],
            ],
            [
              "Facturas (ARCA)",
              [
                {
                  texto: "Ventas · facturas emitidas",
                  destino: { seccion: "arca", pestana: "ventas" },
                },
                {
                  texto: "Compras y gastos",
                  destino: { seccion: "arca", pestana: "compras" },
                },
              ],
            ],
            [
              "Planes de pago",
              [
                {
                  texto: "Planes de pago (Mis Facilidades)",
                  destino: { seccion: "planes" },
                },
              ],
            ],
          ]
        : [
            [
              "IVA",
              [
                {
                  texto: "Libro IVA Ventas (importar o cargar)",
                  destino: { seccion: "arca", pestana: "ventas" },
                },
                {
                  texto: "Libro IVA Compras (importar, cargar o ticket)",
                  destino: { seccion: "arca", pestana: "compras" },
                },
                {
                  texto: "Retenciones y percepciones de IVA",
                  destino: { seccion: "arca", pestana: "deducciones" },
                },
                {
                  texto: "Liquidación y DDJJ de IVA",
                  destino: { seccion: "arca", pestana: "liquidacion" },
                },
              ],
            ],
            [
              nombreIibb,
              [
                {
                  texto: `DDJJ, retenciones y SIRCREB${esConvenio ? " (por provincia)" : ""}`,
                  destino: { seccion: "arca", pestana: "iibb" },
                },
              ],
            ],
            [
              "Ganancias",
              [
                {
                  texto: "DDJJ, quebrantos y retenciones",
                  destino: { seccion: "arca", pestana: "ganancias" },
                },
                ...(esEstudio
                  ? [
                      {
                        texto: "Ajuste por inflación impositivo",
                        destino: {
                          seccion: "contabilidad",
                          vista: "axi",
                        },
                      } as ItemMenu<Destino>,
                    ]
                  : []),
              ],
            ],
            [
              "Planes de pago",
              [
                {
                  texto: "Planes de pago (Mis Facilidades)",
                  destino: { seccion: "planes" },
                },
              ],
            ],
          ],
    },
    {
      texto: "Finanzas",
      activo: [
        "movimientos",
        "tickets",
        "bancos",
        "caja",
        "cuentas",
        "cuentasBancarias",
        "unidades",
      ].includes(seccion),
      grupos: [
        [
          "Movimientos",
          [
            {
              texto: "Cobros y pagos",
              destino: { seccion: "movimientos" },
            },
            {
              texto: "Tickets y facturas (fotos)",
              destino: { seccion: "tickets" },
            },
          ],
        ],
        [
          "Caja y bancos",
          [
            {
              texto: "Caja y bancos día por día",
              destino: { seccion: "caja" },
            },
            {
              texto: "Resumen y conciliación bancaria",
              destino: { seccion: "bancos" },
            },
            {
              texto: "Cuentas bancarias y billeteras",
              destino: { seccion: "cuentasBancarias" },
            },
          ],
        ],
        [
          "Cuentas corrientes",
          [
            {
              texto: "Clientes y proveedores",
              destino: { seccion: "cuentas" },
            },
          ],
        ],
        [
          "Unidades de negocio",
          [
            {
              texto: "Unidades de negocio (crear, corregir, asignar)",
              destino: { seccion: "unidades" },
            },
            ...unidadesConOrdenes.map((u) => ({
              texto: `Órdenes de trabajo (${u.nombre})`,
              destino: { seccion: "ordenes" as const },
            })),
          ],
        ],
      ],
    },
    ...(conexion && unidadesConOrdenes.length
      ? [
          {
            texto: "Órdenes de trabajo",
            destino: { seccion: "ordenes" as const },
            activo: seccion === "ordenes",
          },
        ]
      : []),
    {
      texto: "Inventarios",
      activo: seccion === "inventarios",
      grupos: [
        [
          "Stock",
          [
            {
              texto: "Inventarios y existencias",
              destino: { seccion: "inventarios" },
            },
          ],
        ],
      ],
    },
    {
      texto: "Contabilidad",
      activo: seccion === "contabilidad",
      grupos:
        esEstudio && !esMono
          ? MENU_CONTABLE.map(([titulo, items]) => [
              titulo,
              items.map(([vista, texto]) => ({
                texto,
                destino: { seccion: "contabilidad" as const, vista },
              })),
            ])
          : [],
    },
    ...(conexion
      ? [
          {
            texto: "Mensajes",
            destino: { seccion: "mensajes" as const },
            activo: seccion === "mensajes",
            extra:
              noLeidos > 0 ? (
                <span
                  aria-label={`${noLeidos} sin leer`}
                  className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-marca px-1.5 text-xs font-semibold text-white"
                >
                  {noLeidos}
                </span>
              ) : undefined,
          },
        ]
      : []),
  ];

  const panelTickets = (
    <Tickets
      cuitCliente={cuitCliente}
      onCuitCliente={setCuitElegido}
      comprasArca={compras?.comprobantes ?? []}
      tickets={tickets}
      onTickets={actualizarTickets}
      lector={lector}
      sinLector={sinLector}
      ticketEjemplo={() => descargarEjemplo("ticket-ejemplo.jpg", "image/jpeg")}
      unidades={unidades}
    />
  );

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-x-6 gap-y-2 px-4 py-2.5">
          <span className="shrink-0 text-marca">
            <Marca claro />
          </span>
          <div className="hidden flex-1 lg:block">
            <MenuPrincipal<Destino> onIr={ir} entradas={entradasMenu} />
          </div>
          <div className="ml-auto flex items-center gap-2">
            {conexion?.encabezado}
            <button
              type="button"
              aria-label="Menú"
              onClick={() => setMenuMovil(true)}
              className="rounded-full p-2 text-xl text-stone-700 hover:bg-stone-100 lg:hidden"
            >
              ☰
            </button>
          </div>
        </div>
      </header>
      {menuMovil && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={() => setMenuMovil(false)}
            className="absolute inset-0 bg-stone-900/30"
          />
          <div className="absolute inset-y-0 right-0 w-[85%] max-w-sm overflow-y-auto bg-white p-4 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-marca">
                <Marca claro />
              </span>
              <button
                type="button"
                onClick={() => setMenuMovil(false)}
                className="rounded-full px-3 py-1 text-2xl text-stone-500"
              >
                ×
              </button>
            </div>
            <MenuPrincipal<Destino>
              lista
              onIr={(d) => {
                setMenuMovil(false);
                ir(d);
              }}
              entradas={entradasMenu}
            />
          </div>
        </div>
      )}
      <BarraInferior
        seccion={seccion}
        noLeidos={conexion ? noLeidos : 0}
        conMensajes={Boolean(conexion)}
        onIr={(d) => ir(d)}
        onMenu={() => setMenuMovil(true)}
      />

      {conexion?.salirDeVistaCliente && (
        <div className="bg-amber-100 text-amber-950">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
            <span>
              👁 Estás viendo la app como la ve el cliente de{" "}
              <strong>{conexion.empresa.razon_social}</strong>. Lo que cargues
              acá se guarda igual.
            </span>
            <button
              type="button"
              onClick={conexion.salirDeVistaCliente}
              className="rounded-md bg-amber-950 px-3 py-1 font-medium text-amber-50"
            >
              Volver a mi vista
            </button>
          </div>
        </div>
      )}
      {cargaManual && (
        <CargarComprobante
          operacion={cargaManual}
          onCerrar={() => setCargaManual(null)}
          onGuardar={async (c) => {
            if (!repo || !empresaId)
              throw new Error(
                "Para cargar comprobantes a mano entrá a una empresa.",
              );
            await repo.guardarComprobantes(
              empresaId,
              cargaManual,
              [c],
              `Carga manual ${c.tipoNombre} ${String(c.puntoVenta).padStart(5, "0")}-${String(c.numeroDesde).padStart(8, "0")}`,
            );
            await recargar();
            setAvisoImportacion(
              `${c.tipoNombre} ${String(c.puntoVenta).padStart(5, "0")}-${String(c.numeroDesde).padStart(8, "0")} cargada a mano en ${cargaManual === "ventas" ? "Ventas" : "Compras"} (período ${nombrePeriodo(c.periodo)}).`,
            );
            setCargaManual(null);
          }}
        />
      )}
      {cobroPago && (
        <CobrarPagar
          pedido={cobroPago}
          esEstudio={esEstudio}
          unidades={unidades}
          cuentas={cuentasBancarias.filter((c) => c.activa)}
          onRegistrar={(m) => {
            actualizarMovimientos(
              [...movimientos, m].sort((a, b) =>
                b.fecha.localeCompare(a.fecha),
              ),
            );
            setCobroPago(null);
            setAvisoCobro(
              `${m.tipo === "cobro" ? "Cobro" : "Pago"} registrado: ${m.nota}. Lo ves en Finanzas → Cobros y pagos y en la cuenta corriente.`,
            );
          }}
          onCerrar={() => setCobroPago(null)}
        />
      )}
      {avisoCobro && (
        <div className="mx-auto mt-3 flex max-w-7xl items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">
          <span>✓ {avisoCobro}</span>
          <button
            type="button"
            onClick={() => setAvisoCobro(null)}
            className="font-medium"
          >
            Cerrar
          </button>
        </div>
      )}
      <main className="mx-auto max-w-7xl space-y-6 px-4 pb-28 pt-6 lg:pb-10">
        {errorDatos && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            <span>{errorDatos}</span>
            <button
              type="button"
              onClick={() => setErrorDatos(null)}
              className="shrink-0 font-medium"
            >
              Cerrar
            </button>
          </div>
        )}
        {cargando && (
          <p className="text-sm text-stone-500">
            Cargando los datos de {empresa}…
          </p>
        )}
        {conexion && seccion === "inicio" && !cargando && (
          <AlertasCliente empresa={empresaMono} planes={planes} />
        )}
        {conexion &&
          seccion === "inicio" &&
          !cargando &&
          consultasBanco.length > 0 && (
            <ConsultasCliente
              consultas={consultasBanco}
              esEstudio={esEstudio}
              onIrAlBanco={() => ir({ seccion: "bancos" })}
              onResponder={async (c, respuesta) => {
                await conexion.repo.responderConsulta(c.id!, respuesta);
                setConsultasBanco((l) =>
                  l.map((x) =>
                    x.id === c.id
                      ? {
                          ...x,
                          respuesta: respuesta.trim(),
                          respondidaEn: new Date().toISOString(),
                        }
                      : x,
                  ),
                );
              }}
            />
          )}
        {conexion &&
          seccion === "inicio" &&
          !cargando &&
          unidadesConOrdenes.length > 0 && (
            <button
              type="button"
              onClick={() => ir({ seccion: "ordenes" })}
              className="mb-5 flex w-full items-center justify-between gap-3 rounded-2xl border border-marca/20 bg-white p-4 text-left shadow-sm hover:bg-stone-50"
            >
              <span>
                <span className="block font-semibold">
                  🛠 Órdenes de trabajo ·{" "}
                  {unidadesConOrdenes.map((u) => u.nombre).join(", ")}
                </span>
                <span className="block text-sm text-stone-600">
                  Pedidos de la fábrica, materiales, estado y pagos a cuenta.
                </span>
              </span>
              <span className="shrink-0 rounded-md bg-marca px-3 py-1.5 text-sm font-medium text-white">
                Abrir →
              </span>
            </button>
          )}
        {esMono && seccion === "inicio" && !cargando && (
          <Monotributo
            repo={conexion?.repo}
            empresa={empresaMono}
            ventas={ventas?.comprobantes ?? []}
            compras={[...(compras?.comprobantes ?? []), ...ticketsPendientes]}
            acreditaciones={acreditaciones}
            esEstudio={esEstudio}
            onEmpresa={setEmpresaMono}
            proximos={proximosEmpresa}
          />
        )}
        <div hidden={seccion !== "inicio" || esMono}>
          <Tablero
            empresa={empresa}
            asientos={asientos}
            iniciales={iniciales}
            onIniciales={actualizarIniciales}
            puedeEditarSaldos={conexion?.rol !== "cliente"}
            alertas={alertas}
            onIr={setSeccion}
            unidades={unidades}
            proximos={proximosEmpresa}
            onDescargar={async (inf, formato) => {
              const completo = {
                ...inf,
                cuit: empresaMono.cuit ?? "",
                ventas: comprobantesDelPeriodo(
                  ventas?.comprobantes ?? [],
                  inf.periodo,
                ),
                compras: comprobantesDelPeriodo(
                  [...(compras?.comprobantes ?? []), ...ticketsPendientes],
                  inf.periodo,
                ),
              };
              const informes = await import("@/lib/informes/informe");
              const { logosInforme } = await import("@/lib/informes/logos");
              const logo = await logosInforme();
              if (formato === "excel")
                informes.descargar(
                  await informes.excelInforme(completo, logo.excel),
                  informes.nombreArchivo(completo, "xlsx"),
                );
              else
                informes.descargar(
                  await informes.pdfInforme(completo, logo.pdf),
                  informes.nombreArchivo(completo, "pdf"),
                );
            }}
          />
        </div>
        <div hidden={seccion !== "movimientos"}>
          <section className="mb-6">
            <h1 className="text-2xl font-semibold">Cobros y pagos</h1>
            <p className="mt-1 max-w-3xl text-stone-600">
              El cliente registra lo que cobra y lo que paga: proveedores,
              sueldos, honorarios, gastos e impuestos. Cada movimiento genera su
              asiento con el plan de cuentas; el estudio lo aprueba u observa.
              Los que se pagan por banco se reconocen solos en el resumen
              bancario.
            </p>
          </section>
          <Movimientos
            movimientos={movimientos}
            onMovimientos={actualizarMovimientos}
            vistaFija={conexion?.rol}
            unidades={unidades}
            cuentas={cuentasBancarias.filter((c) => c.activa)}
            clientes={juntarContrapartes(
              [{ nombre: CONSUMIDOR_FINAL, cuit: "" }],
              propias.clientes,
              contrapartes(ventas?.comprobantes ?? []),
            )}
            proveedores={juntarContrapartes(
              propias.proveedores,
              contrapartes(compras?.comprobantes ?? []),
            )}
            onNuevoCliente={async (nombre, cuit) => {
              setPropias((p) => ({
                ...p,
                clientes: [...p.clientes, { nombre, cuit }],
              }));
              if (repo && empresaId)
                guardar(() =>
                  repo.guardarContraparte(empresaId, "cliente", nombre, cuit),
                );
            }}
          />
        </div>
        <div hidden={seccion !== "cuentas"}>
          <section className="mb-6">
            <h1 className="text-2xl font-semibold">Cuentas corrientes</h1>
            <p className="mt-1 max-w-3xl text-stone-600">
              Se arman solas: las facturas salen de Mis Comprobantes y de los
              tickets, y los cobros y pagos, de lo que carga el cliente y de lo
              que se registra desde la conciliación bancaria.
            </p>
          </section>
          <CuentasCorrientes
            clientes={ctasClientes.filter(conArca)}
            proveedores={ctasSoloProveedores.filter(conArca)}
            honorarios={ctasHonorarios.filter(conArca)}
            gastos={ctasGastos.filter(conArca)}
            fechaCorte={fechaCorte}
            sinIdentificar={esEstudio ? sinProveedor.lista : []}
            onIdentificar={(id, a) => {
              const grupo = sinProveedor.grupos.get(id);
              const ids = new Set(grupo ?? [id]);
              const banco = sinProveedor.delBanco.get(id);
              if (banco && a !== "sin_factura") {
                // Débito del banco todavía sin registrar: se registra como pago a ese proveedor.
                registrarDesdeBanco([
                  {
                    id: crypto.randomUUID(),
                    origen: "banco",
                    // Lo que entra es un cobro (o, entre cuentas propias, contra la otra cuenta).
                    tipo:
                      banco.movimiento.importe > 0
                        ? "cobro"
                        : a === "propia"
                          ? "gasto"
                          : "pago_proveedor",
                    retenciones: banco.movimiento.importe > 0 ? [] : undefined,
                    fecha: banco.movimiento.fecha,
                    importe: Math.abs(banco.movimiento.importe),
                    medio: /AHORRO/i.test(
                      resumenBanco?.cuentas.find(
                        (c) => c.numero === banco.cuenta,
                      )?.tipo ?? "",
                    )
                      ? "banco_ca"
                      : "banco_cc",
                    contraparte:
                      a === "propia"
                        ? "Transferencia entre cuentas propias"
                        : a.nombre,
                    cuitContraparte: a === "propia" ? "" : a.cuit,
                    conFactura: a === "propia" ? false : undefined,
                    imputacion: a === "propia" ? "1.1.01.006" : undefined,
                    nota: banco.movimiento.descripcion,
                    estado: "aprobado",
                  },
                ]);
                return;
              }
              actualizarMovimientos(
                movimientos.map((m) =>
                  !ids.has(m.id)
                    ? m
                    : a === "sin_factura"
                      ? {
                          // Compra de contado sin factura a nombre de la empresa: va directo a Compras.
                          ...m,
                          tipo: "gasto",
                          cuenta: "5.1.01.004",
                          conFactura: false,
                        }
                      : a === "propia"
                        ? {
                            ...m,
                            contraparte: "Transferencia entre cuentas propias",
                            cuitContraparte: "",
                            imputacion: "1.1.01.006",
                          }
                        : {
                            ...m,
                            tipo:
                              m.tipo === "cobro" ? m.tipo : "pago_proveedor",
                            contraparte: a.nombre,
                            cuitContraparte: a.cuit,
                          },
                ),
              );
            }}
            empresa={conexion?.empresa.razon_social}
            contacto={
              conexion && esEstudio
                ? {
                    telefono: conexion.empresa.telefono,
                    onAvisar: (asunto, texto) =>
                      conexion.repo.enviarAviso(
                        conexion.empresa.id,
                        asunto,
                        texto,
                      ),
                  }
                : undefined
            }
            onRegistrar={(cuenta, importe, referencia) =>
              setCobroPago({
                tipo:
                  cuenta.lado === "cliente"
                    ? "cobro"
                    : esDeHonorarios(cuenta.cuit)
                      ? "honorarios"
                      : "pago_proveedor",
                contraparte: cuenta.nombre,
                cuit: cuenta.cuit,
                importe,
                referencia,
              })
            }
          />
        </div>
        {conexion?.rol !== "cliente" &&
          seccion === "contabilidad" &&
          !cargando && (
            <Contabilidad
              vista={vistaContable}
              onVista={setVistaContable}
              repo={conexion?.repo}
              empresa={empresaDatos}
              asientos={asientos}
              inventarios={inventarios}
              iniciales={iniciales}
              onIniciales={actualizarIniciales}
              unidades={unidades}
              onGuardarAsiento={async (a) => {
                const id = conexion
                  ? await conexion.repo.guardarAsiento(conexion.empresa.id, a)
                  : crypto.randomUUID();
                setManuales((lista) => [
                  ...lista.filter((x) => x.id !== a.id),
                  { ...a, id, origen: "Manual" },
                ]);
              }}
              onBorrarAsiento={async (id) => {
                if (conexion) await conexion.repo.borrarAsiento(id);
                setManuales((lista) => lista.filter((x) => x.id !== id));
              }}
            />
          )}
        {seccion === "caja" && !cargando && (
          <CajaDiaria
            asientos={asientos}
            iniciales={iniciales}
            unidades={unidades}
          />
        )}
        {seccion === "cuentasBancarias" && !cargando && (
          <CuentasBancarias
            cuentas={cuentasBancarias}
            unidades={unidades}
            onGuardar={async (c) => {
              const id = conexion
                ? await conexion.repo.guardarCuentaBancaria(
                    conexion.empresa.id,
                    c,
                  )
                : (c.id ?? crypto.randomUUID());
              setCuentasBancarias((lista) => [
                ...lista.filter((x) => x.id !== c.id),
                { ...c, id },
              ]);
            }}
            onBorrar={async (id) => {
              if (conexion) await conexion.repo.borrarCuentaBancaria(id);
              setCuentasBancarias((lista) => lista.filter((x) => x.id !== id));
            }}
          />
        )}
        {seccion === "unidades" && !cargando && (
          <div className="space-y-5">
            <section>
              <h1 className="text-2xl font-semibold">Unidades de negocio</h1>
              <p className="mt-1 max-w-3xl text-stone-600">
                Para empresas que llevan cada negocio por separado (por ejemplo,
                una fábrica y un local). Acá se crean, se corrigen o se eliminan
                las unidades, y se indica a qué unidad le vende cada proveedor.
              </p>
            </section>
            {esEstudio && conexion && (
              <section className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
                <h3 className="font-semibold">Las unidades de la empresa</h3>
                <UnidadesEmpresa
                  repo={conexion.repo}
                  empresaId={conexion.empresa.id}
                  onCambio={async () =>
                    setUnidades(
                      await conexion.repo.configUnidades(conexion.empresa.id),
                    )
                  }
                />
              </section>
            )}
            {unidades.unidades.length > 0 ? (
              <AsignacionUnidades
                unidades={unidades}
                ventas={ventas?.comprobantes ?? []}
                compras={[
                  ...(compras?.comprobantes ?? []),
                  ...ticketsPendientes,
                ]}
                onAsignarProveedor={asignarProveedor}
                onAsignarFactura={asignarFactura}
              />
            ) : (
              <p className="rounded-xl bg-stone-50 p-4 text-sm text-stone-600">
                Cuando cargues una unidad, abajo vas a poder asignarle los
                proveedores y ver las ventas de cada punto de venta.
              </p>
            )}
          </div>
        )}
        {seccion === "ordenes" && !cargando && conexion && (
          <OrdenesTrabajo
            repo={conexion.repo}
            empresaId={conexion.empresa.id}
            empresa={conexion.empresa.razon_social}
            unidades={unidadesConOrdenes}
          />
        )}
        {seccion === "planes" && !cargando && (
          <PlanesPago
            planes={planes}
            puedeEditar={esEstudio}
            cuitEmpresa={conexion?.empresa.cuit}
            empresa={empresaMono.razon_social}
            onGuardar={async (p) => {
              const id = conexion
                ? await conexion.repo.guardarPlan(conexion.empresa.id, p)
                : (p.id ?? crypto.randomUUID());
              setPlanes((lista) => {
                const i = lista.findIndex((x) => x.id === p.id);
                const nuevo = { ...p, id };
                return i >= 0
                  ? lista.map((x, j) => (j === i ? nuevo : x))
                  : [...lista, nuevo];
              });
            }}
            onBorrar={async (id) => {
              if (conexion) await conexion.repo.borrarPlan(id);
              setPlanes((lista) => lista.filter((x) => x.id !== id));
            }}
          />
        )}
        {seccion === "inventarios" && !cargando && (
          <Inventarios
            inventarios={inventarios}
            unidades={unidades}
            datosModelo={
              conexion && unidadesConOrdenes.length
                ? async () => {
                    const fabrica = new Set(
                      unidadesConOrdenes.map((u) => u.id),
                    );
                    const ordenes = await conexion.repo.ordenesTrabajo(
                      conexion.empresa.id,
                    );
                    const desde = new Date(
                      Date.now() - 120 * 86400000,
                    ).toLocaleDateString("en-CA");
                    return {
                      enProceso: ordenes
                        .filter((o) => o.estado !== "Terminado")
                        .map((o) => ({
                          producto: [
                            `Pedido ${o.numero}`,
                            o.ot && `OT ${o.ot}`,
                            o.cliente,
                            o.detalle,
                          ]
                            .filter(Boolean)
                            .join(" · "),
                          materiales: o.materiales,
                        })),
                      ultimasCompras: (compras?.comprobantes ?? [])
                        .filter(
                          (c) =>
                            c.fecha >= desde &&
                            fabrica.has(unidadDeCompra(c, unidades) ?? ""),
                        )
                        .sort((a, b) => b.fecha.localeCompare(a.fecha))
                        .map((c) => ({
                          fecha: c.fecha,
                          proveedor: c.contraparte,
                          comprobante: `${c.tipoNombre} ${String(c.puntoVenta).padStart(5, "0")}-${String(c.numeroDesde).padStart(8, "0")}`,
                          neto:
                            Math.round(
                              (c.total - c.iva - c.otrosTributos) * 100,
                            ) / 100,
                        })),
                    };
                  }
                : undefined
            }
            onGuardar={async (inv) => {
              const id = conexion
                ? await conexion.repo.guardarInventario(
                    conexion.empresa.id,
                    inv,
                  )
                : crypto.randomUUID();
              setInventarios((lista) =>
                [...lista.filter((x) => x.id !== inv.id), { ...inv, id }].sort(
                  (a, b) => b.fecha.localeCompare(a.fecha),
                ),
              );
            }}
            onBorrar={async (id) => {
              if (conexion) await conexion.repo.borrarInventario(id);
              setInventarios((lista) => lista.filter((x) => x.id !== id));
            }}
          />
        )}
        {conexion && (
          <div hidden={seccion !== "mensajes"}>
            <Mensajes
              repo={conexion.repo}
              empresaId={conexion.empresa.id}
              soyEstudio={
                conexion.rol === "estudio" ||
                Boolean(conexion.salirDeVistaCliente)
              }
              visible={seccion === "mensajes"}
              onNoLeidos={setNoLeidos}
            />
          </div>
        )}
        <div hidden={seccion !== "tickets"}>
          <section className="mb-6">
            <h1 className="text-2xl font-semibold">Tickets del cliente</h1>
            <p className="mt-1 max-w-3xl text-stone-600">
              Para los tiques que todavía no aparecen en Mis Comprobantes. El
              cliente saca una foto, el sistema lee los datos y el cliente los
              confirma. Se suman al Libro IVA Compras del período y, cuando el
              comprobante aparece en ARCA, se toma el de ARCA y el ticket no se
              cuenta dos veces.
            </p>
          </section>
          {panelTickets}
        </div>
        <div hidden={seccion !== "bancos"}>
          <section className="mb-6">
            <h1 className="text-2xl font-semibold">Bancos</h1>
            <p className="mt-1 max-w-3xl text-stone-600">
              {conexion?.rol === "cliente"
                ? "Subí los resúmenes de tus bancos en PDF, tal como los descargás del home banking: de todos los bancos y de todos los meses. El sistema los lee solos; si hay movimientos que no reconoce, podés indicar qué fueron y el estudio los revisa."
                : "Subí los resúmenes en PDF de todos los bancos y meses. El sistema lee todas las cuentas, controla que los saldos cierren, clasifica cada movimiento con las cuentas del plan y propone qué factura se paga o se cobra con cada transferencia. Los que necesitan tu criterio quedan marcados para revisar."}
            </p>
          </section>
          <Bancos
            archivoExterno={ejemplos?.banco}
            movimientosCliente={movimientos}
            conocidos={conocidos}
            onRegistrar={registrarDesdeBanco}
            onDeshacer={(m) =>
              actualizarMovimientos(movimientos.filter((x) => x.id !== m.id))
            }
            resumenes={resumenes}
            onAgregar={agregarResumenes}
            onQuitar={quitarResumen}
            facturas={{
              ventas: ventas?.comprobantes ?? [],
              compras: [...(compras?.comprobantes ?? []), ...ticketsPendientes],
            }}
            consultas={
              conexion && esEstudio
                ? {
                    lista: consultasBanco,
                    empresa: conexion.empresa.razon_social,
                    telefono: conexion.empresa.telefono,
                    onConsultar: async (c) => {
                      const id = await conexion.repo.guardarConsulta(
                        conexion.empresa.id,
                        c,
                      );
                      setConsultasBanco((l) => [
                        ...l.filter((x) => x.clave !== c.clave),
                        { ...c, id },
                      ]);
                    },
                    onQuitar: async (c) => {
                      if (c.id) await conexion.repo.borrarConsulta(c.id);
                      setConsultasBanco((l) =>
                        l.filter((x) => x.clave !== c.clave),
                      );
                    },
                    onAvisar: (texto) =>
                      conexion.repo.enviarAviso(
                        conexion.empresa.id,
                        "Movimientos del banco a aclarar",
                        texto,
                      ),
                  }
                : undefined
            }
          />
        </div>
        <div hidden={seccion !== "arca"} className="space-y-6">
          <section>
            <h1 className="text-2xl font-semibold">
              {esMono
                ? "Ventas y compras"
                : pestana === "ventas"
                  ? "Ventas"
                  : pestana === "compras"
                    ? "Compras"
                    : apartado === "iibb"
                      ? nombreIibb
                      : apartado === "ganancias"
                        ? "Ganancias"
                        : "IVA"}
            </h1>
            <p className="mt-1 max-w-3xl text-stone-600">
              {!esMono && apartado === "iibb"
                ? esConvenio
                  ? "Subí el PDF de la DDJJ de Convenio Multilateral (CM03) y se carga sola, con lo determinado por provincia. Las retenciones, percepciones y SIRCREB (archivos de SIFERE o de Mis Retenciones) se suben acá y se descuentan."
                  : "Subí el PDF de la DDJJ de Ingresos Brutos de la provincia y se carga sola. Las retenciones, percepciones y SIRCREB se suben acá y se descuentan."
                : !esMono && apartado === "ganancias"
                  ? "Subí el PDF de la DDJJ de Ganancias (F.713 sociedades o F.2711 personas humanas) y los archivos de retenciones y percepciones de Ganancias (Mis Retenciones). Acá se ven los quebrantos de años anteriores."
                  : !esMono && pestana === "ventas"
                    ? "Las facturas que emitió la empresa: se importan de ARCA (Mis Comprobantes emitidos) o se cargan a mano las que todavía no aparecen. Con ellas se arma el Libro IVA Ventas."
                    : !esMono && pestana === "compras"
                      ? "Las facturas y tickets de compras y gastos: se importan de ARCA (Mis Comprobantes recibidos), se cargan a mano o se suben en foto o PDF. Con ellas se arma el Libro IVA Compras."
                      : esMono
                        ? "Descargá de ARCA (Mis Comprobantes) las facturas emitidas y las recibidas y subilas acá: se arma el listado de ventas y de compras, y la facturación de 12 meses para controlar la categoría."
                        : "Subí las retenciones y percepciones de IVA (Mis Retenciones) y el PDF de la DDJJ de IVA (F.2051) o del Libro IVA Digital: se arma la liquidación del mes y se controla contra lo presentado."}
              {conexion
                ? " Lo que subas queda guardado; si subís dos veces el mismo archivo, no se duplica."
                : " En el prototipo los archivos se leen en tu navegador y no se guardan."}
            </p>
            <button
              type="button"
              hidden={Boolean(conexion)}
              onClick={cargarEjemplos}
              className="mt-3 rounded-md border border-marca px-3 py-1.5 text-sm font-medium text-marca hover:bg-marca-claro"
            >
              Probar con archivos de ejemplo
            </button>
          </section>

          {(pestana === "ventas" || pestana === "compras") && (
            <section className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold text-stone-700">
                ¿Cómo querés cargar{" "}
                {pestana === "ventas" ? "las ventas" : "las compras"}?
              </h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById("zonas-arca")
                      ?.scrollIntoView({ behavior: "smooth" })
                  }
                  className="rounded-xl border border-stone-200 p-3 text-left hover:border-marca"
                >
                  <span className="block font-medium">
                    ⬆ Importar desde ARCA
                  </span>
                  <span className="block text-xs text-stone-500">
                    El Excel de Mis Comprobantes{" "}
                    {pestana === "ventas" ? "emitidos" : "recibidos"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setCargaManual(pestana)}
                  className="rounded-xl border border-stone-200 p-3 text-left hover:border-marca"
                >
                  <span className="block font-medium">✍ Cargar a mano</span>
                  <span className="block text-xs text-stone-500">
                    Un comprobante que todavía no está en ARCA
                  </span>
                </button>
                {pestana === "compras" && (
                  <button
                    type="button"
                    onClick={() => setTicketsEnCompras((x) => !x)}
                    className={`rounded-xl border p-3 text-left hover:border-marca ${ticketsEnCompras ? "border-marca bg-marca-claro" : "border-stone-200"}`}
                  >
                    <span className="block font-medium">
                      📷 Subir foto o PDF del ticket
                    </span>
                    <span className="block text-xs text-stone-500">
                      Lee el QR de ARCA y los importes
                    </span>
                  </button>
                )}
              </div>
              {pestana === "compras" && ticketsEnCompras && (
                <div className="mt-4">
                  <Tickets {...panelTickets.props} sinCargaManual />
                </div>
              )}
            </section>
          )}

          <section
            id="zonas-arca"
            className={`grid gap-4 ${esMono ? "lg:grid-cols-2" : apartado === "iva" && (pestana === "ventas" || pestana === "compras") ? "lg:grid-cols-2" : ""}`}
          >
            {avisoImportacion && (
              <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-900 lg:col-span-full">
                ✓ {avisoImportacion}
              </p>
            )}
            {(esMono || pestana === "ventas") && (
              <ZonaArchivo
                operacion="ventas"
                resultado={ventas}
                onResultado={importarComprobantes("ventas")}
                archivoExterno={ejemplos?.ventas}
              />
            )}
            {(esMono || pestana === "compras") && (
              <ZonaArchivo
                operacion="compras"
                resultado={compras}
                onResultado={importarComprobantes("compras")}
                archivoExterno={ejemplos?.compras}
              />
            )}
            {!esMono &&
              pestana !== "ventas" &&
              pestana !== "compras" &&
              pestana !== "unidades" && (
                <ZonaDeducciones
                  key={apartado}
                  archivos={archivosDeducciones}
                  onArchivos={actualizarDeducciones}
                  archivosExternos={ejemplos?.deducciones}
                  texto={
                    apartado === "iibb"
                      ? "Retenciones, percepciones y SIRCREB de Ingresos Brutos: los archivos de SIFERE (.txt), con la provincia de cada una. Podés subir varios."
                      : apartado === "ganancias"
                        ? "Mis Retenciones de ARCA (.xls) con las retenciones y percepciones de Ganancias. Si el mismo archivo trae IVA, cada una va a su impuesto sola."
                        : "Mis Retenciones de ARCA (.xls) con las retenciones y percepciones de IVA. Si el mismo archivo trae Ganancias, cada una va a su impuesto sola."
                  }
                  filtro={(a) =>
                    a.resultado.deducciones.length === 0 ||
                    a.resultado.deducciones.some(
                      (d) =>
                        d.impuesto ===
                        (apartado === "iibb"
                          ? "IIBB"
                          : apartado === "ganancias"
                            ? "Ganancias"
                            : "IVA"),
                    )
                  }
                />
              )}
          </section>

          {!esMono &&
            esEstudio &&
            pestana !== "ventas" &&
            pestana !== "compras" &&
            pestana !== "unidades" && (
              <SubirDdjj
                key={apartado}
                apartado={apartado}
                nombreIibb={nombreIibb}
                cuitEmpresa={empresaMono.cuit}
                onLeida={aplicarDdjj}
                ganancias={ganancias}
                onBorrarGanancias={(cierre) => {
                  setGanancias((g) => {
                    const n = { ...g };
                    delete n[cierre];
                    return n;
                  });
                  if (repo && empresaId)
                    guardar(() =>
                      repo.borrarDeclaracion(empresaId, "ganancias", cierre),
                    );
                }}
              />
            )}

          {!esMono && esEstudio && apartado === "ganancias" && (
            <PanelQuebrantos
              ganancias={ganancias}
              manuales={quebrantosManuales}
              indices={indicesIpc}
              puedeEditar={esEstudio}
              onManual={(cierre, importe) => {
                setQuebrantosManuales((q) => {
                  const n = { ...q };
                  if (importe === null) delete n[cierre];
                  else n[cierre] = importe;
                  return n;
                });
                if (repo && empresaId)
                  guardar(() =>
                    importe === null
                      ? repo.borrarDeclaracion(empresaId, "quebranto", cierre)
                      : repo.guardarDeclaracion(
                          empresaId,
                          "quebranto",
                          cierre,
                          { importe },
                          "carga manual",
                        ),
                  );
              }}
            />
          )}

          {periodo && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  hidden={!esMono && apartado !== "iva"}
                  className="flex flex-wrap gap-1 rounded-lg bg-stone-200/70 p-1"
                >
                  {pestanas.map(([id, texto]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPestana(id)}
                      className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                        pestana === id
                          ? "bg-white text-marca shadow-sm"
                          : "text-stone-600 hover:text-stone-900"
                      }`}
                    >
                      {texto}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <span className="text-stone-600">Período</span>
                  <select
                    value={periodo}
                    onChange={(e) => setPeriodoElegido(e.target.value)}
                    className="rounded-md border border-stone-300 bg-white px-3 py-1.5 capitalize"
                  >
                    {periodos.map((p) => (
                      <option key={p} value={p}>
                        {nombrePeriodo(p)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {pestana === "ventas" && (
                <LibroIva
                  titulo={`${esMono ? "Ventas" : "Libro IVA Ventas"} · ${nombrePeriodo(periodo)}`}
                  comprobantes={ventasPeriodo}
                  simple={esMono}
                  onQuitar={
                    esEstudio && repo && empresaId
                      ? (c) =>
                          guardar(async () => {
                            await repo.borrarComprobante(
                              empresaId,
                              "ventas",
                              c,
                            );
                            await recargar();
                          })
                      : undefined
                  }
                  accion={{
                    texto: "Cobrar",
                    onClick: (c) =>
                      setCobroPago({
                        tipo: "cobro",
                        contraparte: c.contraparte,
                        cuit: c.cuitContraparte,
                        importe: c.total,
                        referencia: `${c.tipoNombre} ${String(c.puntoVenta).padStart(5, "0")}-${String(c.numeroDesde).padStart(8, "0")}`,
                        unidad: unidadDeVenta(c, unidades),
                      }),
                  }}
                />
              )}
              {pestana === "compras" && (
                <>
                  <LibroIva
                    titulo={`${esMono ? "Compras y gastos" : "Libro IVA Compras"} · ${nombrePeriodo(periodo)}`}
                    comprobantes={comprasPeriodo}
                    simple={esMono}
                    onQuitar={
                      esEstudio && repo && empresaId
                        ? (c) =>
                            guardar(async () => {
                              await repo.borrarComprobante(
                                empresaId,
                                "compras",
                                c,
                              );
                              await recargar();
                            })
                        : undefined
                    }
                    accion={{
                      texto: "Pagar",
                      onClick: (c) =>
                        setCobroPago({
                          tipo: "pago_proveedor",
                          contraparte: c.contraparte,
                          cuit: c.cuitContraparte,
                          importe: c.total,
                          referencia: `${c.tipoNombre} ${String(c.puntoVenta).padStart(5, "0")}-${String(c.numeroDesde).padStart(8, "0")}`,
                          unidad: unidadDeCompra(c, unidades),
                        }),
                    }}
                  />
                  {esEstudio && conexion && !esMono && (
                    <CuentasProveedores
                      compras={[
                        ...(compras?.comprobantes ?? []),
                        ...ticketsPendientes,
                      ]}
                      movimientos={movimientos}
                      asignadas={cuentasProv}
                      materiaPrima={
                        new Set(
                          Object.entries(unidades.proveedores)
                            .filter(([, u]) =>
                              unidadesConOrdenes.some((x) => x.id === u),
                            )
                            .map(([cuit]) => cuit),
                        )
                      }
                      puedeEditar={esEstudio}
                      onGuardar={async (cambios) => {
                        await conexion.repo.guardarCuentasProveedor(
                          conexion.empresa.id,
                          cambios,
                        );
                        setCuentasProv((a) => {
                          const n = { ...a };
                          for (const [cuit, c] of Object.entries(cambios))
                            if (c) n[cuit] = c;
                            else delete n[cuit];
                          return n;
                        });
                      }}
                    />
                  )}
                </>
              )}
              {pestana === "deducciones" && !esMono && (
                <TablaDeducciones
                  deducciones={deduccionesDe("IVA")}
                  periodo={periodo}
                />
              )}
              {pestana === "unidades" && (
                <AsignacionUnidades
                  unidades={unidades}
                  ventas={ventas?.comprobantes ?? []}
                  compras={[
                    ...(compras?.comprobantes ?? []),
                    ...ticketsPendientes,
                  ]}
                  onAsignarProveedor={asignarProveedor}
                />
              )}
              {pestana === "liquidacion" && !esMono && ivaPeriodo && (
                <PanelLiquidacion
                  ventas={ventasPeriodo}
                  compras={comprasPeriodo}
                  periodoIva={ivaPeriodo}
                  guardada={ivaGuardadas[ivaPeriodo.periodo]}
                  desdeArchivos={ivaDesdeArchivos}
                  puedeEditar={conexion?.rol !== "cliente"}
                  onCambiar={(campo, valor) => {
                    const g = ivaGuardadas[ivaPeriodo.periodo] ?? {
                      manual: {},
                    };
                    const manual = { ...g.manual };
                    if (valor === undefined) delete manual[campo];
                    else manual[campo] = valor;
                    guardarIva(ivaPeriodo.periodo, { ...g, manual });
                  }}
                  onPresentada={(presentada) => {
                    const g = ivaGuardadas[ivaPeriodo.periodo] ?? {
                      manual: {},
                    };
                    const l = ivaPeriodo.liquidacion;
                    guardarIva(ivaPeriodo.periodo, {
                      libro: g.libro,
                      // Al presentarla se fijan los datos usados y el resultado que se arrastra.
                      manual: presentada ? { ...ivaPeriodo.manual } : g.manual,
                      presentada,
                      resultado: presentada
                        ? {
                            saldoTecnicoAFavor: l.saldoTecnicoAFavor,
                            saldoLibreDisponibilidad:
                              l.saldoLibreDisponibilidad,
                            saldoAPagar: l.saldoAPagar,
                          }
                        : undefined,
                    });
                  }}
                />
              )}
              {pestana === "ganancias" && !esMono && (
                <TablaDeducciones
                  deducciones={deduccionesDe("Ganancias")}
                  periodo={periodo}
                />
              )}
              {pestana === "iibb" && !esMono && periodo && (
                <div className="space-y-4">
                  <TablaDeducciones
                    deducciones={deduccionesDe("IIBB")}
                    periodo={periodo}
                  />
                  <PanelIibb
                    key={periodo}
                    periodo={periodo}
                    guardada={iibbGuardadas[periodo]}
                    cadena={cadenaIibb.get(periodo)}
                    desdeArchivos={deduccionesIibb(deducciones, periodo)}
                    puedeEditar={conexion?.rol !== "cliente"}
                    onGuardar={(d) => guardarIibb(periodo, d)}
                  />
                </div>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
