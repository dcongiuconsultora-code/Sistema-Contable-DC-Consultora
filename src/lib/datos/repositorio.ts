import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Deduccion } from "@/lib/arca/retenciones";
import type { Comprobante, Operacion } from "@/lib/arca/tipos";
import type { ResumenBancario } from "@/lib/bancos/tipos";
import type { ResumenCargado } from "@/lib/bancos/resumenes";
import type { SaldosIniciales } from "@/lib/contabilidad/indicadores";
import type { Movimiento } from "@/lib/movimientos/tipos";
import type { TicketExtraido } from "@/lib/tickets/esquema";
import type { ConfigUnidades, Unidad } from "@/lib/unidades/unidades";
import type { OrdenTrabajo } from "@/lib/ordenes/ordenes";
import type { ConsultaBanco } from "@/lib/bancos/consultas";
import type { Comparativo } from "@/lib/contabilidad/comparativo";
import type { ClientePlanilla } from "@/lib/ordenes/planilla";
import { INDICES_FACPCE, type Indices } from "@/lib/inflacion/indices";
import type { CorreccionesAxi } from "@/lib/impuestos/axi";
import type { Asiento } from "@/lib/contabilidad/diario";
import { nombreCuenta } from "@/lib/plan/plan";
import type { Inventario } from "@/lib/inventarios/inventarios";
import type { Plantilla } from "@/lib/avisos/avisos";
import type { DatosIibb } from "@/lib/impuestos/asientos";
import type { DatosArca } from "@/lib/arca/constancia";
import type { Reparto } from "@/lib/arca/tipos";
import type { LiquidacionGuardada } from "@/lib/iva/liquidacion";
import type { CuentaBancaria } from "@/lib/cuentas-bancarias/cuentas";
import type { PlanPago } from "@/lib/vencimientos/vencimientos";
import {
  comprobanteAFila,
  type DatosResumen,
  deduccionAFila,
  type FilaComprobante,
  type FilaDeduccion,
  type FilaMovimiento,
  type FilaMovimientoBancario,
  filaAComprobante,
  filaADeduccion,
  filaAMovimiento,
  filasAResumen,
  movimientoAFila,
  resumenAFilas,
} from "./mapeo";

export interface Empresa {
  id: string;
  razon_social: string;
  cuit: string;
  condicion_iva: string;
  /** Mes en que cierra el ejercicio (1 a 12). */
  mes_cierre?: number;
  /** Impuestos para los vencimientos; null = los de su condición frente al IVA. */
  impuestos?: string[] | null;
  categoria_monotributo?: string | null;
  actividad_monotributo?: "servicios" | "bienes" | null;
  // Ficha del cliente
  actividad?: string;
  domicilio?: string;
  localidad?: string;
  provincia?: string;
  codigo_postal?: string;
  telefono?: string;
  email_contacto?: string;
  contacto?: string;
  inicio_actividades?: string | null;
  iibb_numero?: string;
  iibb_regimen?: string;
  notas?: string;
  /** Lo que informa la constancia de inscripción de ARCA. */
  datos_arca?: DatosArca | null;
}

/** Campos de la ficha del cliente que se editan juntos. */
export const CAMPOS_FICHA = [
  "razon_social",
  "cuit",
  "condicion_iva",
  "actividad",
  "domicilio",
  "localidad",
  "provincia",
  "codigo_postal",
  "telefono",
  "email_contacto",
  "contacto",
  "inicio_actividades",
  "iibb_numero",
  "iibb_regimen",
  "notas",
  "datos_arca",
] as const;
export type FichaEmpresa = Pick<Empresa, (typeof CAMPOS_FICHA)[number]>;

/** Lo que el estudio completa al cerrar un ejercicio. */
export interface DatosCierre {
  existenciaFinal?: Record<string, number>;
  actividad?: string;
  domicilio?: string;
  ejercicioNumero?: string;
  /** Correcciones del estudio al ajuste por inflación impositivo. */
  axi?: CorreccionesAxi;
  /** Cuenta del plan elegida para cada renglón del balance importado (para el año siguiente). */
  mapeoApertura?: Record<string, string>;
  /** Saldos de inicio con que se armó este ejercicio (se guardan al cerrarlo, para poder volver). */
  saldosInicioEjercicio?: { fecha: string; saldos: Record<string, number> };
  /** Avance (0 a 100) de cada orden de trabajo sin terminar al cierre, para valuar lo que está en proceso. */
  avancesOT?: Record<string, number>;
  /** Estados y anexos de este ejercicio tal como se presentaron (comparativo del siguiente). */
  comparativo?: Comparativo;
}

export interface Mensaje {
  id: string;
  /** Solo los avisos del estudio tienen asunto. */
  asunto?: string | null;
  texto: string;
  deEstudio: boolean;
  creadoEn: string;
  leido: boolean;
}

export interface Perfil {
  usuario_id: string;
  nombre: string;
  rol: "estudio" | "cliente";
}

export interface TicketGuardado {
  id: string;
  datos: TicketExtraido;
  /** URL temporal para mostrar la foto. */
  foto: string;
  porQr: boolean;
  unidad?: string;
}

export interface ArchivoDeduccionesGuardado {
  id: string;
  nombre: string;
  origen: Deduccion["origen"];
  deducciones: Deduccion[];
}

export interface DatosEmpresa {
  ventas: Comprobante[];
  compras: Comprobante[];
  movimientos: Movimiento[];
  tickets: TicketGuardado[];
  archivosDeducciones: ArchivoDeduccionesGuardado[];
  saldos: SaldosIniciales;
  resumenes: ResumenCargado[];
  unidades: ConfigUnidades;
}

/** null si la app corre sin base de datos (el prototipo). */
export function crearCliente(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && clave ? createClient(url, clave) : null;
}

function fallar(error: { message: string } | null, que: string): void {
  if (error) throw new Error(`No se pudo ${que}: ${error.message}`);
}

/** Las consultas de Supabase devuelven hasta 1000 filas: se piden de a páginas. */
async function todas<T>(
  consulta: (
    desde: number,
    hasta: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  que: string,
) {
  // La primera página sola (casi siempre alcanza); si viene llena, las siguientes se piden de a
  // varias a la vez en lugar de una detrás de otra.
  const PAGINA = 1000;
  const EN_PARALELO = 4;
  const primera = await consulta(0, PAGINA - 1);
  fallar(primera.error, que);
  const filas: T[] = [...(primera.data ?? [])];
  if (!primera.data || primera.data.length < PAGINA) return filas;
  for (let pagina = 1; ; pagina += EN_PARALELO) {
    const tanda = await Promise.all(
      Array.from({ length: EN_PARALELO }, (_, i) =>
        consulta((pagina + i) * PAGINA, (pagina + i + 1) * PAGINA - 1),
      ),
    );
    for (const { data, error } of tanda) {
      fallar(error, que);
      for (const f of data ?? []) filas.push(f);
      if (!data || data.length < PAGINA) return filas;
    }
  }
}

function filaDeOrden(empresaId: string, o: OrdenTrabajo) {
  return {
    empresa_id: empresaId,
    unidad_id: o.unidadId ?? null,
    numero: o.numero.trim(),
    fecha: o.fecha,
    cliente: o.cliente.trim(),
    tipo: o.tipo.trim(),
    detalle: o.detalle.trim(),
    cantidad: o.cantidad,
    total: o.total,
    iva_aparte: o.ivaAparte,
    con_factura: o.conFactura,
    factura: o.factura.trim(),
    materiales: o.materiales,
    ot: o.ot.trim(),
    estado: o.estado,
    pagos: o.pagos,
  };
}

function ordenDeFila(f: Record<string, unknown>): OrdenTrabajo {
  return {
    id: f.id as string,
    unidadId: (f.unidad_id as string | null) ?? null,
    numero: (f.numero as string) ?? "",
    fecha: f.fecha as string,
    cliente: (f.cliente as string) ?? "",
    tipo: (f.tipo as string) ?? "",
    detalle: (f.detalle as string) ?? "",
    cantidad: Number(f.cantidad ?? 0),
    total: Number(f.total ?? 0),
    ivaAparte: Number(f.iva_aparte ?? 0),
    conFactura: !!f.con_factura,
    factura: (f.factura as string) ?? "",
    materiales: Number(f.materiales ?? 0),
    ot: (f.ot as string) ?? "",
    estado: f.estado as OrdenTrabajo["estado"],
    pagos: Array.isArray(f.pagos) ? (f.pagos as OrdenTrabajo["pagos"]) : [],
  };
}

export class Repositorio {
  constructor(private db: SupabaseClient) {}

  // Usuarios y empresas ------------------------------------------------------------------------

  async perfil(usuarioId: string): Promise<Perfil | null> {
    const { data, error } = await this.db
      .from("perfiles")
      .select("usuario_id, nombre, rol")
      .eq("usuario_id", usuarioId)
      .maybeSingle();
    fallar(error, "leer el perfil");
    return data;
  }

  async empresas(): Promise<Empresa[]> {
    const { data, error } = await this.db
      .from("empresas")
      .select(
        "id, razon_social, cuit, condicion_iva, mes_cierre, impuestos, categoria_monotributo, actividad_monotributo, actividad, domicilio, localidad, provincia, codigo_postal, telefono, email_contacto, contacto, inicio_actividades, iibb_numero, iibb_regimen, notas, datos_arca",
      )
      .order("razon_social");
    fallar(error, "leer las empresas");
    return data ?? [];
  }

  async crearEmpresa(e: Omit<Empresa, "id">): Promise<Empresa> {
    const { data, error } = await this.db
      .from("empresas")
      .insert(e)
      .select(
        "id, razon_social, cuit, condicion_iva, mes_cierre, impuestos, categoria_monotributo, actividad_monotributo, actividad, domicilio, localidad, provincia, codigo_postal, telefono, email_contacto, contacto, inicio_actividades, iibb_numero, iibb_regimen, notas, datos_arca",
      )
      .single();
    fallar(error, "crear la empresa");
    return data!;
  }

  async editarEmpresa(id: string, cambios: Partial<FichaEmpresa>) {
    const { error } = await this.db
      .from("empresas")
      .update(cambios)
      .eq("id", id);
    fallar(error, "guardar los datos de la empresa");
  }

  /** Borra la empresa y, en cascada, todo lo cargado en ella. */
  async borrarEmpresa(id: string) {
    // Las fotos de los tickets están guardadas aparte: se borran primero (si falla, sigue igual).
    const fotos = await this.db.storage
      .from("tickets")
      .list(id, { limit: 1000 });
    if (fotos.data?.length)
      await this.db.storage
        .from("tickets")
        .remove(fotos.data.map((f) => `${id}/${f.name}`));
    const { data, error } = await this.db
      .from("empresas")
      .delete()
      .eq("id", id)
      .select("id");
    fallar(error, "eliminar la empresa");
    if (!data?.length)
      throw new Error("No se pudo eliminar la empresa (¿tenés permiso?).");
  }

  async actualizarEmpresa(
    id: string,
    cambios: Partial<
      Pick<
        Empresa,
        | "mes_cierre"
        | "impuestos"
        | "categoria_monotributo"
        | "actividad_monotributo"
      >
    >,
  ) {
    const { error } = await this.db
      .from("empresas")
      .update(cambios)
      .eq("id", id);
    fallar(error, "guardar los datos de la empresa");
  }

  // Cierre de ejercicio e índices ----------------------------------------------------------------

  async cierre(empresaId: string, fecha: string): Promise<DatosCierre | null> {
    const { data, error } = await this.db
      .from("cierres_ejercicio")
      .select("datos")
      .eq("empresa_id", empresaId)
      .eq("cierre", fecha)
      .maybeSingle();
    fallar(error, "leer el cierre del ejercicio");
    return (data?.datos as DatosCierre) ?? null;
  }

  /** Datos del último cierre guardado (para no volver a escribir la carátula cada año). */
  async ultimoCierre(empresaId: string): Promise<DatosCierre | null> {
    const { data, error } = await this.db
      .from("cierres_ejercicio")
      .select("datos")
      .eq("empresa_id", empresaId)
      .order("cierre", { ascending: false })
      .limit(1)
      .maybeSingle();
    fallar(error, "leer el último cierre");
    return (data?.datos as DatosCierre) ?? null;
  }

  async guardarCierre(empresaId: string, fecha: string, datos: DatosCierre) {
    const { error } = await this.db.from("cierres_ejercicio").upsert({
      empresa_id: empresaId,
      cierre: fecha,
      datos,
      actualizado_en: new Date().toISOString(),
    });
    fallar(error, "guardar el cierre del ejercicio");
  }

  /** Índices FACPCE: los que trae la app más los que se subieron después. */
  async indices(): Promise<Indices> {
    const { data, error } = await this.db
      .from("indices_inflacion")
      .select("mes, valor");
    fallar(error, "leer los índices de inflación");
    const todos = { ...INDICES_FACPCE };
    for (const f of data ?? []) todos[f.mes] = Number(f.valor);
    return todos;
  }

  async guardarIndices(indices: Indices) {
    const filas = Object.entries(indices)
      .filter(
        ([mes, valor]) => Math.abs((INDICES_FACPCE[mes] ?? 0) - valor) > 1e-4,
      )
      .map(([mes, valor]) => ({ mes, valor }));
    if (!filas.length) return 0;
    const { error } = await this.db.from("indices_inflacion").upsert(filas);
    fallar(error, "guardar los índices");
    return filas.length;
  }

  /** Manda ahora los recordatorios de vencimientos (lo mismo que hace la tarea diaria). */
  async mandarRecordatorios(): Promise<{
    empresas: number;
    avisos: number;
    mails: number;
    errores: string[];
  }> {
    const { data } = await this.db.auth.getSession();
    const r = await fetch("/api/recordatorios", {
      headers: { authorization: `Bearer ${data.session?.access_token ?? ""}` },
    });
    const cuerpo = await r.json().catch(() => ({}));
    if (!r.ok)
      throw new Error(
        cuerpo.error ?? "No se pudieron mandar los recordatorios.",
      );
    return cuerpo;
  }

  /** Si el servidor tiene configurado el mail del estudio para mandar avisos. */
  async correoConfigurado(): Promise<boolean> {
    const { data } = await this.db.auth.getSession();
    const r = await fetch("/api/avisos/mail", {
      headers: { authorization: `Bearer ${data.session?.access_token ?? ""}` },
    }).catch(() => null);
    if (!r?.ok) return false;
    return Boolean((await r.json().catch(() => ({}))).configurado);
  }

  /** Manda un mail al cliente desde la cuenta del estudio (y lo deja en sus mensajes). */
  async mandarMailCliente(
    empresaId: string,
    asunto: string,
    texto: string,
  ): Promise<string[]> {
    const { data } = await this.db.auth.getSession();
    const r = await fetch("/api/avisos/mail", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${data.session?.access_token ?? ""}`,
      },
      body: JSON.stringify({ empresaId, asunto, texto }),
    });
    const cuerpo = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(cuerpo.error ?? "No se pudo mandar el mail.");
    return cuerpo.para ?? [];
  }

  /** El estudio crea (o renueva) la contraseña de un usuario invitado; devuelve la contraseña. */
  async crearClave(email: string): Promise<string> {
    const { data } = await this.db.auth.getSession();
    const respuesta = await fetch("/api/usuarios/clave", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${data.session?.access_token ?? ""}`,
      },
      body: JSON.stringify({ email }),
    });
    const cuerpo = (await respuesta.json().catch(() => ({}))) as {
      clave?: string;
      error?: string;
    };
    if (!respuesta.ok || !cuerpo.clave)
      throw new Error(cuerpo.error ?? "No se pudo crear la contraseña.");
    return cuerpo.clave;
  }

  async invitaciones(empresaId: string): Promise<string[]> {
    const { data, error } = await this.db
      .from("invitaciones")
      .select("email")
      .eq("empresa_id", empresaId)
      .order("email");
    fallar(error, "leer las invitaciones");
    return (data ?? []).map((i) => i.email);
  }

  async invitar(email: string, empresaId: string) {
    const { error } = await this.db
      .from("invitaciones")
      .upsert({ email: email.trim().toLowerCase(), empresa_id: empresaId });
    fallar(error, "invitar");
  }

  async quitarInvitacion(email: string, empresaId: string) {
    const { error } = await this.db
      .from("invitaciones")
      .delete()
      .eq("email", email)
      .eq("empresa_id", empresaId);
    fallar(error, "quitar la invitación");
  }

  // Todo lo de una empresa ---------------------------------------------------------------------

  async cargar(empresaId: string): Promise<DatosEmpresa> {
    const [
      comprobantes,
      movimientos,
      tickets,
      deducciones,
      archivos,
      saldos,
      resumenes,
      unidades,
    ] = await Promise.all([
      todas<FilaComprobante>(
        (d, h) =>
          this.db
            .from("comprobantes")
            .select("*")
            .eq("empresa_id", empresaId)
            .order("fecha")
            .range(d, h),
        "leer los comprobantes",
      ),
      todas<FilaMovimiento>(
        (d, h) =>
          this.db
            .from("movimientos")
            .select("*")
            .eq("empresa_id", empresaId)
            .order("fecha", { ascending: false })
            .range(d, h),
        "leer los movimientos",
      ),
      this.tickets(empresaId),
      todas<FilaDeduccion & { archivo_id: string | null }>(
        (d, h) =>
          this.db
            .from("deducciones")
            .select("*")
            .eq("empresa_id", empresaId)
            .order("fecha")
            .range(d, h),
        "leer las retenciones",
      ),
      this.db
        .from("archivos_importados")
        .select("id, nombre, tipo")
        .eq("empresa_id", empresaId)
        .in("tipo", ["mis_retenciones", "sircreb"])
        .order("cargado_en"),
      this.db
        .from("saldos_iniciales")
        .select("fecha, cuenta, importe")
        .eq("empresa_id", empresaId),
      this.resumenes(empresaId),
      this.configUnidades(empresaId),
    ]);
    fallar(archivos.error, "leer los archivos importados");
    fallar(saldos.error, "leer los saldos de inicio");

    const deduccionesPorArchivo = new Map<string, Deduccion[]>();
    for (const f of deducciones) {
      const lista = deduccionesPorArchivo.get(f.archivo_id ?? "") ?? [];
      lista.push(filaADeduccion(f));
      deduccionesPorArchivo.set(f.archivo_id ?? "", lista);
    }
    return {
      ventas: comprobantes
        .filter((c) => c.operacion === "ventas")
        .map((c, i) => filaAComprobante(c, i + 1)),
      compras: comprobantes
        .filter((c) => c.operacion === "compras")
        .map((c, i) => filaAComprobante(c, i + 1)),
      movimientos: movimientos.map(filaAMovimiento),
      tickets,
      archivosDeducciones: (archivos.data ?? []).map((a) => ({
        id: a.id,
        nombre: a.nombre,
        origen: a.tipo === "sircreb" ? "SIRCREB" : "Mis Retenciones",
        deducciones: deduccionesPorArchivo.get(a.id) ?? [],
      })),
      saldos: {
        fecha: saldos.data?.[0]?.fecha ?? "",
        saldos: Object.fromEntries(
          (saldos.data ?? []).map((s) => [s.cuenta, Number(s.importe)]),
        ),
      },
      resumenes,
      unidades,
    };
  }

  /** Créditos en pesos de todos los resúmenes bancarios subidos desde una fecha. */
  async acreditacionesBanco(
    empresaId: string,
    desde: string,
  ): Promise<{ fecha: string; importe: number }[]> {
    const filas = await todas<{
      fecha: string;
      importe: number;
      tipo_cuenta: string;
    }>(
      (d, h) =>
        this.db
          .from("movimientos_bancarios")
          .select("fecha, importe, tipo_cuenta")
          .eq("empresa_id", empresaId)
          .gt("importe", 0)
          .gte("fecha", desde)
          .order("fecha")
          .range(d, h),
      "leer los movimientos del banco",
    );
    return filas
      .filter((f) => !/U\$S|USD|D[OÓ]LAR/i.test(f.tipo_cuenta))
      .map((f) => ({ fecha: f.fecha, importe: Number(f.importe) }));
  }

  /** Lo facturado por empresa desde una fecha (para las alertas de monotributo del estudio). */
  async facturadoPorEmpresa(
    empresaIds: string[],
    desde: string,
  ): Promise<Record<string, number>> {
    if (!empresaIds.length) return {};
    const filas = await todas<{ empresa_id: string; total: number }>(
      (d, h) =>
        this.db
          .from("comprobantes")
          .select("empresa_id, total")
          .in("empresa_id", empresaIds)
          .eq("operacion", "ventas")
          .gte("fecha", desde)
          .range(d, h),
      "leer lo facturado",
    );
    const r: Record<string, number> = {};
    for (const f of filas)
      r[f.empresa_id] = (r[f.empresa_id] ?? 0) + Number(f.total);
    return r;
  }

  // Planes de pago ------------------------------------------------------------------------------

  /** Planes de pago de una empresa, o de todas (para el estudio) si no se indica. */
  async planesPago(empresaId?: string): Promise<Record<string, PlanPago[]>> {
    let consulta = this.db
      .from("planes_pago")
      .select(
        "id, empresa_id, organismo, numero, descripcion, cuotas, primera_cuota, importe_cuota, dia_vencimiento, cuotas_pagadas, estado, detalle_cuotas",
      )
      .order("creado_en");
    if (empresaId) consulta = consulta.eq("empresa_id", empresaId);
    const { data, error } = await consulta;
    fallar(error, "leer los planes de pago");
    const r: Record<string, PlanPago[]> = {};
    for (const f of data ?? [])
      (r[f.empresa_id] ??= []).push({
        id: f.id,
        organismo: f.organismo,
        numero: f.numero,
        descripcion: f.descripcion,
        cuotas: f.cuotas,
        primeraCuota: f.primera_cuota,
        importeCuota: Number(f.importe_cuota),
        diaVencimiento: f.dia_vencimiento,
        cuotasPagadas: f.cuotas_pagadas ?? [],
        estado: f.estado,
        detalleCuotas: f.detalle_cuotas ?? null,
      });
    return r;
  }

  async guardarPlan(empresaId: string, p: PlanPago): Promise<string> {
    const { data, error } = await this.db
      .from("planes_pago")
      .upsert({
        ...(p.id ? { id: p.id } : {}),
        empresa_id: empresaId,
        organismo: p.organismo.trim() || "ARCA",
        numero: p.numero.trim(),
        descripcion: p.descripcion.trim(),
        cuotas: p.cuotas,
        primera_cuota: p.primeraCuota,
        importe_cuota: p.importeCuota,
        dia_vencimiento: p.diaVencimiento,
        cuotas_pagadas: p.cuotasPagadas,
        estado: p.estado,
        detalle_cuotas: p.detalleCuotas ?? null,
      })
      .select("id")
      .single();
    fallar(error, "guardar el plan de pago");
    return data!.id;
  }

  async borrarPlan(id: string) {
    const { error } = await this.db.from("planes_pago").delete().eq("id", id);
    fallar(error, "borrar el plan de pago");
  }

  // Cuentas bancarias y billeteras ---------------------------------------------------------------

  async cuentasBancarias(empresaId: string): Promise<CuentaBancaria[]> {
    const { data, error } = await this.db
      .from("cuentas_bancarias")
      .select(
        "id, clase, entidad, tipo_cuenta, moneda, numero, cbu, alias, cuenta_contable, unidad_id, activa",
      )
      .eq("empresa_id", empresaId)
      .order("creada_en");
    fallar(error, "leer las cuentas bancarias");
    return (data ?? []).map((f) => ({
      id: f.id,
      clase: f.clase,
      entidad: f.entidad,
      tipoCuenta: f.tipo_cuenta,
      moneda: f.moneda,
      numero: f.numero,
      cbu: f.cbu,
      alias: f.alias,
      cuentaContable: f.cuenta_contable,
      unidad: f.unidad_id,
      activa: f.activa,
    }));
  }

  async guardarCuentaBancaria(
    empresaId: string,
    c: CuentaBancaria,
  ): Promise<string> {
    const { data, error } = await this.db
      .from("cuentas_bancarias")
      .upsert({
        ...(c.id ? { id: c.id } : {}),
        empresa_id: empresaId,
        clase: c.clase,
        entidad: c.entidad.trim(),
        tipo_cuenta: c.tipoCuenta,
        moneda: c.moneda,
        numero: c.numero.trim(),
        cbu: c.cbu,
        alias: c.alias.trim(),
        cuenta_contable: c.cuentaContable,
        unidad_id: c.unidad ?? null,
        activa: c.activa,
      })
      .select("id")
      .single();
    fallar(error, "guardar la cuenta");
    return data!.id;
  }

  async borrarCuentaBancaria(id: string) {
    const { error } = await this.db
      .from("cuentas_bancarias")
      .delete()
      .eq("id", id);
    fallar(error, "borrar la cuenta");
  }

  // Liquidaciones de IVA -----------------------------------------------------------------------

  async liquidacionesIva(
    empresaId: string,
  ): Promise<Record<string, LiquidacionGuardada>> {
    const { data, error } = await this.db
      .from("liquidaciones_iva")
      .select("periodo, manual, presentada, resultado, ddjj, libro")
      .eq("empresa_id", empresaId);
    fallar(error, "leer las liquidaciones de IVA");
    return Object.fromEntries(
      (data ?? []).map((f) => [
        f.periodo,
        {
          manual: f.manual ?? {},
          presentada: f.presentada,
          resultado: f.resultado ?? undefined,
          ddjj: f.ddjj ?? undefined,
          libro: f.libro ?? undefined,
        },
      ]),
    );
  }

  async guardarLiquidacionIva(
    empresaId: string,
    periodo: string,
    g: LiquidacionGuardada,
  ) {
    const { error } = await this.db.from("liquidaciones_iva").upsert({
      empresa_id: empresaId,
      periodo,
      manual: g.manual,
      presentada: Boolean(g.presentada),
      resultado: g.resultado ?? null,
      ddjj: g.ddjj ?? null,
      libro: g.libro ?? null,
      actualizado_en: new Date().toISOString(),
    });
    fallar(error, "guardar la liquidación de IVA");
  }

  /** DDJJ anuales importadas (por ahora, Ganancias de sociedades), por período. */
  async declaraciones<T>(
    empresaId: string,
    impuesto: string,
  ): Promise<Record<string, T>> {
    const { data, error } = await this.db
      .from("declaraciones_juradas")
      .select("periodo, datos")
      .eq("empresa_id", empresaId)
      .eq("impuesto", impuesto);
    fallar(error, "leer las declaraciones juradas");
    return Object.fromEntries((data ?? []).map((f) => [f.periodo, f.datos]));
  }

  async guardarDeclaracion(
    empresaId: string,
    impuesto: string,
    periodo: string,
    datos: unknown,
    archivo: string,
  ) {
    const { error } = await this.db.from("declaraciones_juradas").upsert({
      empresa_id: empresaId,
      impuesto,
      periodo,
      datos,
      archivo,
      actualizado_en: new Date().toISOString(),
    });
    fallar(error, "guardar la declaración jurada");
  }

  async borrarDeclaracion(
    empresaId: string,
    impuesto: string,
    periodo: string,
  ) {
    const { error } = await this.db
      .from("declaraciones_juradas")
      .delete()
      .eq("empresa_id", empresaId)
      .eq("impuesto", impuesto)
      .eq("periodo", periodo);
    fallar(error, "borrar la declaración jurada");
  }

  async liquidacionesIibb(
    empresaId: string,
  ): Promise<Record<string, DatosIibb>> {
    const { data, error } = await this.db
      .from("liquidaciones_iibb")
      .select("periodo, datos")
      .eq("empresa_id", empresaId);
    fallar(error, "leer las DDJJ de Ingresos Brutos");
    return Object.fromEntries((data ?? []).map((f) => [f.periodo, f.datos]));
  }

  async guardarLiquidacionIibb(
    empresaId: string,
    periodo: string,
    datos: DatosIibb | null,
  ) {
    const { error } = datos
      ? await this.db.from("liquidaciones_iibb").upsert({
          empresa_id: empresaId,
          periodo,
          datos,
          actualizado_en: new Date().toISOString(),
        })
      : await this.db
          .from("liquidaciones_iibb")
          .delete()
          .eq("empresa_id", empresaId)
          .eq("periodo", periodo);
    fallar(error, "guardar la DDJJ de Ingresos Brutos");
  }

  // Parámetros del estudio ---------------------------------------------------------------------

  async parametro<T>(clave: string): Promise<T | null> {
    const { data, error } = await this.db
      .from("parametros")
      .select("valor")
      .eq("clave", clave)
      .maybeSingle();
    fallar(error, "leer los parámetros");
    return (data?.valor as T) ?? null;
  }

  async guardarParametro(clave: string, valor: unknown) {
    const { error } = await this.db
      .from("parametros")
      .upsert({ clave, valor, actualizado_en: new Date().toISOString() });
    fallar(error, "guardar los parámetros");
  }

  // Inventarios ---------------------------------------------------------------------------------

  async inventarios(empresaId: string): Promise<Inventario[]> {
    const { data, error } = await this.db
      .from("inventarios")
      .select("id, fecha, unidad_id, descripcion, lineas")
      .eq("empresa_id", empresaId)
      .order("fecha", { ascending: false });
    fallar(error, "leer los inventarios");
    return (data ?? []).map((f) => ({
      id: f.id,
      fecha: f.fecha,
      unidad: f.unidad_id,
      descripcion: f.descripcion,
      lineas: f.lineas,
    }));
  }

  async guardarInventario(empresaId: string, inv: Inventario): Promise<string> {
    const { data, error } = await this.db
      .from("inventarios")
      .upsert({
        ...(inv.id ? { id: inv.id } : {}),
        empresa_id: empresaId,
        fecha: inv.fecha,
        unidad_id: inv.unidad ?? null,
        descripcion: inv.descripcion,
        lineas: inv.lineas,
        actualizado_en: new Date().toISOString(),
      })
      .select("id")
      .single();
    fallar(error, "guardar el inventario");
    return data!.id;
  }

  async borrarInventario(id: string) {
    const { error } = await this.db.from("inventarios").delete().eq("id", id);
    fallar(error, "borrar el inventario");
  }

  // Asientos manuales ---------------------------------------------------------------------------

  async asientosManuales(empresaId: string): Promise<Asiento[]> {
    const filas = await todas<{
      id: string;
      fecha: string;
      descripcion: string;
      lineas: Asiento["lineas"];
      unidad_id: string | null;
    }>(
      (desde, hasta) =>
        this.db
          .from("asientos_manuales")
          .select("id, fecha, descripcion, lineas, unidad_id")
          .eq("empresa_id", empresaId)
          .order("fecha")
          .range(desde, hasta),
      "leer los asientos manuales",
    );
    return filas.map((f) => ({
      id: f.id,
      fecha: f.fecha,
      origen: "Manual" as const,
      descripcion: f.descripcion,
      lineas: f.lineas.map((l) => ({ ...l, nombre: nombreCuenta(l.cuenta) })),
      unidad: f.unidad_id,
    }));
  }

  async guardarAsiento(empresaId: string, a: Asiento): Promise<string> {
    const { data, error } = await this.db
      .from("asientos_manuales")
      .upsert({
        ...(a.id ? { id: a.id } : {}),
        empresa_id: empresaId,
        fecha: a.fecha,
        descripcion: a.descripcion,
        lineas: a.lineas.map(({ cuenta, debe, haber, detalle }) => ({
          cuenta,
          debe,
          haber,
          ...(detalle ? { detalle } : {}),
        })),
        unidad_id: a.unidad ?? null,
      })
      .select("id")
      .single();
    fallar(error, "guardar el asiento");
    return data!.id;
  }

  async borrarAsiento(id: string) {
    const { error } = await this.db
      .from("asientos_manuales")
      .delete()
      .eq("id", id);
    fallar(error, "borrar el asiento");
  }

  // Mensajes entre el cliente y el estudio ------------------------------------------------------

  async mensajes(empresaId: string): Promise<Mensaje[]> {
    const { data, error } = await this.db
      .from("mensajes")
      .select("id, asunto, texto, de_estudio, creado_en, leido")
      .eq("empresa_id", empresaId)
      .order("creado_en")
      .limit(500);
    fallar(error, "leer los mensajes");
    return (data ?? []).map((m) => ({
      id: m.id,
      asunto: m.asunto,
      texto: m.texto,
      deEstudio: m.de_estudio,
      creadoEn: m.creado_en,
      leido: m.leido,
    }));
  }

  async enviarMensaje(empresaId: string, texto: string) {
    const { error } = await this.db
      .from("mensajes")
      .insert({ empresa_id: empresaId, texto: texto.trim() });
    fallar(error, "enviar el mensaje");
  }

  /** Aviso del estudio a una empresa: queda en sus mensajes, con constancia de lectura. */
  async enviarAviso(empresaId: string, asunto: string, texto: string) {
    const { error } = await this.db.from("mensajes").insert({
      empresa_id: empresaId,
      asunto: asunto.trim(),
      texto: texto.trim(),
    });
    fallar(error, "enviar el aviso");
  }

  /** Avisos enviados (los más nuevos primero), con si el cliente ya los leyó. */
  async avisosEnviados(): Promise<
    {
      id: string;
      empresaId: string;
      asunto: string;
      creadoEn: string;
      leido: boolean;
    }[]
  > {
    const { data, error } = await this.db
      .from("mensajes")
      .select("id, empresa_id, asunto, creado_en, leido")
      .not("asunto", "is", null)
      .eq("de_estudio", true)
      .order("creado_en", { ascending: false })
      .limit(200);
    fallar(error, "leer los avisos enviados");
    return (data ?? []).map((m) => ({
      id: m.id,
      empresaId: m.empresa_id,
      asunto: m.asunto,
      creadoEn: m.creado_en,
      leido: m.leido,
    }));
  }

  async plantillas(): Promise<Plantilla[]> {
    const { data, error } = await this.db
      .from("plantillas_aviso")
      .select("id, nombre, asunto, cuerpo")
      .order("nombre");
    fallar(error, "leer los modelos de aviso");
    return data ?? [];
  }

  async guardarPlantilla(p: Plantilla): Promise<string> {
    const { data, error } = await this.db
      .from("plantillas_aviso")
      .upsert({
        ...(p.id ? { id: p.id } : {}),
        nombre: p.nombre,
        asunto: p.asunto,
        cuerpo: p.cuerpo,
        actualizado_en: new Date().toISOString(),
      })
      .select("id")
      .single();
    fallar(error, "guardar el modelo");
    return data!.id;
  }

  async borrarPlantilla(id: string) {
    const { error } = await this.db
      .from("plantillas_aviso")
      .delete()
      .eq("id", id);
    fallar(error, "borrar el modelo");
  }

  /** Mails de los usuarios invitados a cada empresa (para mandarles el aviso por correo). */
  async mailsPorEmpresa(): Promise<Record<string, string[]>> {
    const { data, error } = await this.db
      .from("invitaciones")
      .select("email, empresa_id");
    fallar(error, "leer los mails de los clientes");
    const r: Record<string, string[]> = {};
    for (const f of data ?? []) (r[f.empresa_id] ??= []).push(f.email);
    return r;
  }

  /** Marca como leídos los mensajes que escribió la otra parte (la base no deja marcar los propios). */
  async marcarLeidos(empresaId: string, deEstudio: boolean) {
    const { error } = await this.db
      .from("mensajes")
      .update({ leido: true })
      .eq("empresa_id", empresaId)
      .eq("de_estudio", deEstudio)
      .eq("leido", false);
    fallar(error, "marcar los mensajes como leídos");
  }

  /** Cuántos mensajes de la otra parte faltan leer, por empresa. */
  async noLeidos(soyEstudio: boolean): Promise<Record<string, number>> {
    const { data, error } = await this.db
      .from("mensajes")
      .select("empresa_id")
      .eq("de_estudio", !soyEstudio)
      .eq("leido", false)
      .limit(1000);
    fallar(error, "contar los mensajes sin leer");
    const cuenta: Record<string, number> = {};
    for (const m of data ?? [])
      cuenta[m.empresa_id] = (cuenta[m.empresa_id] ?? 0) + 1;
    return cuenta;
  }

  // Unidades de negocio ------------------------------------------------------------------------

  async unidades(empresaId: string): Promise<Unidad[]> {
    const { data, error } = await this.db
      .from("unidades_negocio")
      .select("id, nombre, puntos_venta, cuentas_bancarias, ordenes_trabajo")
      .eq("empresa_id", empresaId)
      .order("orden")
      .order("nombre");
    fallar(error, "leer las unidades de negocio");
    return (data ?? []).map((u) => ({
      id: u.id,
      nombre: u.nombre,
      puntosVenta: u.puntos_venta ?? [],
      cuentasBancarias: u.cuentas_bancarias ?? [],
      ordenesTrabajo: !!u.ordenes_trabajo,
    }));
  }

  async configUnidades(empresaId: string): Promise<ConfigUnidades> {
    const [unidades, proveedores] = await Promise.all([
      this.unidades(empresaId),
      this.db
        .from("proveedores_unidad")
        .select("cuit, unidad_id, reparto")
        .eq("empresa_id", empresaId),
    ]);
    fallar(proveedores.error, "leer los proveedores por unidad");
    return {
      unidades,
      proveedores: Object.fromEntries(
        (proveedores.data ?? []).map((p) => [p.cuit, p.unidad_id]),
      ),
      repartos: Object.fromEntries(
        (proveedores.data ?? [])
          .filter((p) => Array.isArray(p.reparto) && p.reparto.length)
          .map((p) => [p.cuit, p.reparto as Reparto]),
      ),
    };
  }

  async guardarUnidad(
    empresaId: string,
    u: Omit<Unidad, "id"> & { id?: string },
  ) {
    const { error } = await this.db.from("unidades_negocio").upsert({
      ...(u.id ? { id: u.id } : {}),
      empresa_id: empresaId,
      nombre: u.nombre.trim(),
      puntos_venta: u.puntosVenta,
      cuentas_bancarias: u.cuentasBancarias,
      ordenes_trabajo: !!u.ordenesTrabajo,
    });
    fallar(error, "guardar la unidad de negocio");
  }

  async borrarUnidad(id: string) {
    const { error } = await this.db
      .from("unidades_negocio")
      .delete()
      .eq("id", id);
    fallar(error, "borrar la unidad de negocio");
  }

  /** Indica a qué unidad le vende un proveedor; null la quita. */
  async asignarProveedor(
    empresaId: string,
    cuit: string,
    unidadId: string | null,
    /** Prorrateo entre unidades (la primera queda como unidad del proveedor). */
    reparto: Reparto | null = null,
  ) {
    const principal = reparto?.length ? reparto[0].unidad : unidadId;
    const { error } = principal
      ? await this.db.from("proveedores_unidad").upsert({
          empresa_id: empresaId,
          cuit,
          unidad_id: principal,
          reparto: reparto?.length ? reparto : null,
        })
      : await this.db
          .from("proveedores_unidad")
          .delete()
          .eq("empresa_id", empresaId)
          .eq("cuit", cuit);
    fallar(error, "asignar el proveedor a la unidad");
  }

  private async registrarArchivo(
    empresaId: string,
    tipo: string,
    nombre: string,
    datos: object = {},
  ): Promise<string> {
    const { data, error } = await this.db
      .from("archivos_importados")
      .insert({ empresa_id: empresaId, tipo, nombre, datos })
      .select("id")
      .single();
    fallar(error, "registrar el archivo");
    return data!.id;
  }

  /** Guarda los comprobantes de un archivo de Mis Comprobantes. Los que ya estaban no se duplican. */
  async guardarComprobantes(
    empresaId: string,
    operacion: Operacion,
    comprobantes: Comprobante[],
    nombreArchivo: string,
  ) {
    const archivoId = await this.registrarArchivo(
      empresaId,
      operacion === "ventas" ? "emitidos" : "recibidos",
      nombreArchivo,
    );
    const filas = comprobantes.map((c) =>
      comprobanteAFila(c, empresaId, operacion, archivoId),
    );
    for (let i = 0; i < filas.length; i += 500) {
      const { error } = await this.db
        .from("comprobantes")
        .upsert(filas.slice(i, i + 500), {
          onConflict:
            "empresa_id,operacion,tipo_codigo,punto_venta,numero_desde,cuit_contraparte",
        });
      fallar(error, "guardar los comprobantes");
    }
  }

  /** Clientes y proveedores cargados a mano en la empresa (además de los de ARCA). */
  async contrapartes(empresaId: string): Promise<{
    clientes: { nombre: string; cuit: string }[];
    proveedores: { nombre: string; cuit: string }[];
  }> {
    const { data, error } = await this.db
      .from("contrapartes")
      .select("tipo, nombre, cuit")
      .eq("empresa_id", empresaId)
      .order("nombre");
    fallar(error, "leer los clientes y proveedores");
    const de = (t: string) =>
      (data ?? [])
        .filter((x) => x.tipo === t)
        .map((x) => ({ nombre: x.nombre, cuit: x.cuit }));
    return { clientes: de("cliente"), proveedores: de("proveedor") };
  }

  async guardarContraparte(
    empresaId: string,
    tipo: "cliente" | "proveedor",
    nombre: string,
    cuit: string,
  ) {
    const { error } = await this.db
      .from("contrapartes")
      .upsert(
        { empresa_id: empresaId, tipo, nombre: nombre.trim(), cuit },
        { onConflict: "empresa_id,tipo,nombre" },
      );
    fallar(error, "guardar el cliente");
  }

  /** Clientes con datos de contacto (los cargados a mano o desde la planilla de clientes). */
  async fichasClientes(empresaId: string): Promise<ClientePlanilla[]> {
    const { data, error } = await this.db
      .from("contrapartes")
      .select("nombre, cuit, domicilio, localidad, telefono, email")
      .eq("empresa_id", empresaId)
      .eq("tipo", "cliente")
      .order("nombre");
    fallar(error, "leer los clientes");
    return (data ?? []) as ClientePlanilla[];
  }

  /** Carga (o actualiza) varios clientes con sus datos de contacto. */
  async guardarFichasClientes(empresaId: string, lista: ClientePlanilla[]) {
    for (let i = 0; i < lista.length; i += 500) {
      const { error } = await this.db.from("contrapartes").upsert(
        lista.slice(i, i + 500).map((c) => ({
          empresa_id: empresaId,
          tipo: "cliente",
          ...c,
          nombre: c.nombre.trim(),
        })),
        { onConflict: "empresa_id,tipo,nombre" },
      );
      fallar(error, "guardar los clientes");
    }
  }

  // Cuenta de gasto de cada proveedor -------------------------------------------------------------

  async cuentasProveedor(empresaId: string): Promise<Record<string, string>> {
    const { data, error } = await this.db
      .from("cuentas_proveedor")
      .select("cuit, cuenta")
      .eq("empresa_id", empresaId);
    fallar(error, "leer las cuentas de los proveedores");
    return Object.fromEntries((data ?? []).map((x) => [x.cuit, x.cuenta]));
  }

  /** Asigna (o con null quita) la cuenta de gasto de varios proveedores. */
  async guardarCuentasProveedor(
    empresaId: string,
    cambios: Record<string, string | null>,
  ) {
    const poner = Object.entries(cambios).filter(([, c]) => c);
    const quitar = Object.entries(cambios)
      .filter(([, c]) => !c)
      .map(([cuit]) => cuit);
    if (poner.length) {
      const { error } = await this.db.from("cuentas_proveedor").upsert(
        poner.map(([cuit, cuenta]) => ({
          empresa_id: empresaId,
          cuit,
          cuenta,
          actualizado_en: new Date().toISOString(),
        })),
      );
      fallar(error, "guardar las cuentas de los proveedores");
    }
    if (quitar.length) {
      const { error } = await this.db
        .from("cuentas_proveedor")
        .delete()
        .eq("empresa_id", empresaId)
        .in("cuit", quitar);
      fallar(error, "quitar las cuentas de los proveedores");
    }
  }

  // Consultas al cliente sobre el banco -----------------------------------------------------------

  async consultasBanco(empresaId: string): Promise<ConsultaBanco[]> {
    const { data, error } = await this.db
      .from("consultas_banco")
      .select("*")
      .eq("empresa_id", empresaId)
      .order("fecha");
    fallar(error, "leer las consultas del banco");
    return (data ?? []).map((c) => ({
      id: c.id,
      clave: c.clave,
      fecha: c.fecha,
      descripcion: c.descripcion,
      importe: Number(c.importe),
      cuenta: c.cuenta,
      pregunta: c.pregunta,
      respuesta: c.respuesta,
      respondidaEn: c.respondida_en,
    }));
  }

  async guardarConsulta(empresaId: string, c: ConsultaBanco): Promise<string> {
    const { data, error } = await this.db
      .from("consultas_banco")
      .upsert(
        {
          empresa_id: empresaId,
          clave: c.clave,
          fecha: c.fecha,
          descripcion: c.descripcion,
          importe: c.importe,
          cuenta: c.cuenta,
          pregunta: c.pregunta,
        },
        { onConflict: "empresa_id,clave" },
      )
      .select("id")
      .single();
    fallar(error, "guardar la consulta");
    return data!.id;
  }

  async responderConsulta(id: string, respuesta: string) {
    const { error } = await this.db
      .from("consultas_banco")
      .update({
        respuesta: respuesta.trim(),
        respondida_en: respuesta.trim() ? new Date().toISOString() : null,
      })
      .eq("id", id);
    fallar(error, "guardar la respuesta");
  }

  async borrarConsulta(id: string) {
    const { error } = await this.db
      .from("consultas_banco")
      .delete()
      .eq("id", id);
    fallar(error, "quitar la consulta");
  }

  // Órdenes de trabajo ---------------------------------------------------------------------------

  async ordenesTrabajo(empresaId: string): Promise<OrdenTrabajo[]> {
    const todas: OrdenTrabajo[] = [];
    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await this.db
        .from("ordenes_trabajo")
        .select("*")
        .eq("empresa_id", empresaId)
        .order("fecha", { ascending: false })
        .order("numero", { ascending: false })
        .range(desde, desde + 999);
      fallar(error, "leer las órdenes de trabajo");
      todas.push(...(data ?? []).map(ordenDeFila));
      if ((data ?? []).length < 1000) return todas;
    }
  }

  async guardarOrden(empresaId: string, o: OrdenTrabajo): Promise<string> {
    const { data, error } = await this.db
      .from("ordenes_trabajo")
      .upsert({ ...(o.id ? { id: o.id } : {}), ...filaDeOrden(empresaId, o) })
      .select("id")
      .single();
    fallar(error, "guardar la orden de trabajo");
    return data!.id;
  }

  async borrarOrden(id: string) {
    const { error } = await this.db
      .from("ordenes_trabajo")
      .delete()
      .eq("id", id);
    fallar(error, "borrar la orden de trabajo");
  }

  /** Alta de muchas órdenes juntas (al pasar la planilla Excel). */
  async importarOrdenes(empresaId: string, ordenes: OrdenTrabajo[]) {
    for (let i = 0; i < ordenes.length; i += 500) {
      const { error } = await this.db
        .from("ordenes_trabajo")
        .insert(
          ordenes.slice(i, i + 500).map((o) => filaDeOrden(empresaId, o)),
        );
      fallar(error, "importar las órdenes de trabajo");
    }
  }

  /** Elige la unidad de negocio de una factura (null: vuelve a la del proveedor). */
  async asignarUnidadComprobante(
    empresaId: string,
    operacion: Operacion,
    c: Comprobante,
    unidadId: string | null,
    reparto: Reparto | null = null,
  ) {
    const { error } = await this.db
      .from("comprobantes")
      .update({
        unidad_id: reparto?.length ? null : unidadId,
        reparto: reparto?.length ? reparto : null,
      })
      .eq("empresa_id", empresaId)
      .eq("operacion", operacion)
      .eq("tipo_codigo", c.tipoCodigo)
      .eq("punto_venta", c.puntoVenta)
      .eq("numero_desde", c.numeroDesde)
      .eq("cuit_contraparte", c.cuitContraparte);
    fallar(error, "guardar la unidad de la factura");
  }

  /** Quita un comprobante cargado (por ejemplo, uno duplicado). Solo el estudio. */
  async borrarComprobante(
    empresaId: string,
    operacion: Operacion,
    c: Comprobante,
  ) {
    const { error } = await this.db
      .from("comprobantes")
      .delete()
      .eq("empresa_id", empresaId)
      .eq("operacion", operacion)
      .eq("tipo_codigo", c.tipoCodigo)
      .eq("punto_venta", c.puntoVenta)
      .eq("numero_desde", c.numeroDesde)
      .eq("cuit_contraparte", c.cuitContraparte);
    fallar(error, "quitar el comprobante");
  }

  async guardarDeducciones(
    empresaId: string,
    nombre: string,
    origen: Deduccion["origen"],
    deducciones: Deduccion[],
  ): Promise<string> {
    const archivoId = await this.registrarArchivo(
      empresaId,
      origen === "SIRCREB" ? "sircreb" : "mis_retenciones",
      nombre,
    );
    const filas = deducciones.map((d) =>
      deduccionAFila(d, empresaId, archivoId),
    );
    for (let i = 0; i < filas.length; i += 500) {
      const { error } = await this.db
        .from("deducciones")
        .insert(filas.slice(i, i + 500));
      fallar(error, "guardar las retenciones");
    }
    return archivoId;
  }

  async borrarArchivo(archivoId: string) {
    const { error } = await this.db
      .from("deducciones")
      .delete()
      .eq("archivo_id", archivoId);
    fallar(error, "borrar las retenciones del archivo");
    const r = await this.db
      .from("archivos_importados")
      .delete()
      .eq("id", archivoId)
      .select("id");
    fallar(r.error, "borrar el archivo");
    if (!r.data?.length)
      throw new Error("Solo puede quitar este archivo quien lo subió.");
  }

  // Movimientos del cliente ----------------------------------------------------------------------

  async guardarMovimientos(empresaId: string, movimientos: Movimiento[]) {
    if (movimientos.length === 0) return;
    const { error } = await this.db.from("movimientos").upsert(
      movimientos.map((m) => ({
        ...movimientoAFila(m, empresaId),
        actualizado_en: new Date().toISOString(),
      })),
    );
    fallar(error, "guardar los movimientos");
  }

  async borrarMovimientos(ids: string[]) {
    if (ids.length === 0) return;
    const { error } = await this.db.from("movimientos").delete().in("id", ids);
    fallar(error, "borrar los movimientos");
  }

  // Tickets con foto ---------------------------------------------------------------------------

  private async tickets(empresaId: string): Promise<TicketGuardado[]> {
    const { data, error } = await this.db
      .from("tickets")
      .select("id, datos, foto, por_qr, unidad_id")
      .eq("empresa_id", empresaId)
      .order("creado_en");
    fallar(error, "leer los tickets");
    const filas = data ?? [];
    const rutas = filas.map((t) => t.foto).filter(Boolean) as string[];
    const firmadas = rutas.length
      ? await this.db.storage.from("tickets").createSignedUrls(rutas, 60 * 60)
      : { data: [] };
    const url = new Map(
      (firmadas.data ?? []).map((f) => [f.path, f.signedUrl]),
    );
    return filas.map((t) => ({
      id: t.id,
      datos: t.datos,
      foto: (t.foto && url.get(t.foto)) || "",
      porQr: t.por_qr,
      unidad: t.unidad_id ?? undefined,
    }));
  }

  async guardarTicket(
    empresaId: string,
    ticket: {
      id: string;
      datos: TicketExtraido;
      porQr: boolean;
      unidad?: string;
    },
    foto: Blob | null,
  ) {
    let ruta: string | undefined;
    if (foto) {
      ruta = `${empresaId}/${ticket.id}.${foto.type === "image/png" ? "png" : foto.type === "image/webp" ? "webp" : "jpg"}`;
      const subida = await this.db.storage
        .from("tickets")
        .upload(ruta, foto, { upsert: true, contentType: foto.type });
      fallar(subida.error, "subir la foto del ticket");
    }
    const { error } = await this.db.from("tickets").upsert({
      id: ticket.id,
      empresa_id: empresaId,
      datos: ticket.datos,
      por_qr: ticket.porQr,
      unidad_id: ticket.unidad ?? null,
      ...(ruta ? { foto: ruta } : {}),
    });
    fallar(error, "guardar el ticket");
  }

  async borrarTicket(id: string) {
    const { error } = await this.db.from("tickets").delete().eq("id", id);
    fallar(error, "borrar el ticket");
  }

  // Banco ----------------------------------------------------------------------------------------

  /** Todos los resúmenes bancarios subidos (varios bancos y meses), del más viejo al más nuevo. */
  async resumenes(empresaId: string): Promise<ResumenCargado[]> {
    const { data, error } = await this.db
      .from("archivos_importados")
      .select("id, nombre, datos")
      .eq("empresa_id", empresaId)
      .eq("tipo", "resumen_bancario")
      .order("cargado_en", { ascending: true });
    fallar(error, "leer los resúmenes bancarios");
    if (!data?.length) return [];
    const filas = await todas<FilaMovimientoBancario>(
      (d, h) =>
        this.db
          .from("movimientos_bancarios")
          .select("*")
          .eq("empresa_id", empresaId)
          .not("archivo_id", "is", null)
          .order("orden")
          .range(d, h),
      "leer los movimientos del banco",
    );
    const porArchivo = new Map<string, FilaMovimientoBancario[]>();
    for (const f of filas) {
      const lista = porArchivo.get(f.archivo_id);
      if (lista) lista.push(f);
      else porArchivo.set(f.archivo_id, [f]);
    }
    return data.map((a) => ({
      id: a.id,
      nombre: a.nombre,
      resumen: filasAResumen(
        a.datos as DatosResumen,
        porArchivo.get(a.id) ?? [],
      ),
    }));
  }

  /** Guarda un resumen bancario; devuelve el id del archivo. */
  async guardarResumen(
    empresaId: string,
    resumen: ResumenBancario,
    nombre: string,
  ): Promise<string> {
    const { datos } = resumenAFilas(resumen, empresaId, "");
    const archivoId = await this.registrarArchivo(
      empresaId,
      "resumen_bancario",
      nombre,
      datos,
    );
    const { filas } = resumenAFilas(resumen, empresaId, archivoId);
    for (let i = 0; i < filas.length; i += 500) {
      const { error } = await this.db
        .from("movimientos_bancarios")
        .insert(filas.slice(i, i + 500));
      fallar(error, "guardar los movimientos del banco");
    }
    return archivoId;
  }

  /** Quita un resumen bancario con sus movimientos. */
  async borrarResumen(archivoId: string) {
    const r = await this.db
      .from("archivos_importados")
      .delete()
      .eq("id", archivoId)
      .select("id");
    fallar(r.error, "quitar el resumen");
    if (!r.data?.length)
      throw new Error(
        "Solo puede quitar este resumen quien lo subió o el estudio.",
      );
  }

  // Saldos de inicio ---------------------------------------------------------------------------

  async guardarSaldos(empresaId: string, s: SaldosIniciales) {
    const borrar = await this.db
      .from("saldos_iniciales")
      .delete()
      .eq("empresa_id", empresaId);
    fallar(borrar.error, "actualizar los saldos de inicio");
    const filas = Object.entries(s.saldos).map(([cuenta, importe]) => ({
      empresa_id: empresaId,
      fecha: s.fecha || "1900-01-01",
      cuenta,
      importe,
    }));
    if (filas.length === 0) return;
    const { error } = await this.db.from("saldos_iniciales").insert(filas);
    fallar(error, "guardar los saldos de inicio");
  }
}
