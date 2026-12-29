"use client";

import {
  type Comparativo,
  resultadosAnteriores,
} from "@/lib/contabilidad/comparativo";
import { useEffect, useMemo, useRef, useState } from "react";
import type { OrdenTrabajo } from "@/lib/ordenes/ordenes";
import { leerXlsx } from "@/lib/arca/leer-archivo";
import type { Asiento } from "@/lib/contabilidad/diario";
import {
  calcularEstados,
  type EstadosContables,
  type Renglon,
} from "@/lib/contabilidad/estados";
import type { SaldosIniciales } from "@/lib/contabilidad/indicadores";
import type {
  DatosCierre,
  Empresa,
  Repositorio,
} from "@/lib/datos/repositorio";
import { fechaCorta, pesos } from "@/lib/formato";
import {
  INDICES_FACPCE,
  type Indices,
  indicesDesdeFilas,
  ultimoMes,
} from "@/lib/inflacion/indices";
import { nombreCuenta } from "@/lib/plan/plan";
import { AxiImpositivo } from "./AxiImpositivo";
import { CierreEjercicio } from "./CierreEjercicio";
import {
  existenciaAFecha,
  type Inventario,
} from "@/lib/inventarios/inventarios";

const BIENES_DE_CAMBIO = [
  "1.1.05.001",
  "1.1.05.002",
  "1.1.05.003",
  "1.1.05.004",
  "1.1.05.005",
  "1.1.05.006",
];

/** Un año después del cierre anterior. */
function cierreSugerido(anterior: string) {
  if (!anterior) return "";
  const d = new Date(`${anterior}T12:00:00Z`);
  const fin = new Date(
    Date.UTC(d.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate()),
  );
  // Si el anterior era fin de mes, el nuevo también.
  const finDeMes =
    new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
    ).getUTCDate() === d.getUTCDate();
  if (finDeMes)
    fin.setUTCDate(
      new Date(
        Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth() + 1, 0),
      ).getUTCDate(),
    );
  return fin.toISOString().slice(0, 10);
}

function nombreMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, 15)).toLocaleDateString("es-AR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function numero(texto: string) {
  const limpio = texto.replace(/\./g, "").replace(",", ".").trim();
  if (!limpio) return null;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

function Tabla({
  titulo,
  renglones,
  total,
  conAnterior = true,
}: {
  titulo: string;
  renglones: Renglon[];
  total: [string, number, number | null];
  conAnterior?: boolean;
}) {
  const visibles = renglones.filter((r) => r.actual || r.anterior);
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs uppercase tracking-wide text-stone-500">
          <th className="py-1.5 font-medium">{titulo}</th>
          <th className="py-1.5 text-right font-medium">Actual</th>
          {conAnterior && (
            <th className="py-1.5 text-right font-medium">Anterior</th>
          )}
        </tr>
      </thead>
      <tbody className="divide-y divide-stone-100">
        {visibles.length === 0 && (
          <tr>
            <td className="py-1.5 text-stone-400" colSpan={3}>
              Sin saldos
            </td>
          </tr>
        )}
        {visibles.map((r) => (
          <tr key={`${titulo}-${r.clave}`}>
            <td className="py-1.5">
              <details>
                <summary className="cursor-pointer">{r.nombre}</summary>
                <ul className="mt-1 space-y-0.5 pl-4 text-xs text-stone-500">
                  {r.cuentas.map((c) => (
                    <li key={c.codigo} className="flex justify-between gap-3">
                      <span>{c.nombre}</span>
                      <span className="tabular-nums">{pesos(c.actual)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </td>
            <td className="cifra py-1.5">{pesos(r.actual)}</td>
            {conAnterior && (
              <td className="cifra py-1.5 text-stone-500">
                {r.anterior === null ? "—" : pesos(r.anterior)}
              </td>
            )}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-stone-300 font-semibold">
          <td className="py-1.5">{total[0]}</td>
          <td className="cifra py-1.5">{pesos(total[1])}</td>
          {conAnterior && (
            <td className="cifra py-1.5 text-stone-500">
              {total[2] === null ? "—" : pesos(total[2])}
            </td>
          )}
        </tr>
      </tfoot>
    </table>
  );
}

function Vista({ e }: { e: EstadosContables }) {
  const t = e.totales;
  const r = (clave: string) =>
    e.resultados.find((x) => x.clave === clave)?.actual ?? 0;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="space-y-4 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
        <h3 className="font-semibold">Estado de situación patrimonial</h3>
        <Tabla
          titulo="Activo corriente"
          renglones={e.rubros.AC}
          total={["Total", ...t.activoCorriente]}
        />
        <Tabla
          titulo="Activo no corriente"
          renglones={e.rubros.ANC}
          total={["Total del activo", ...t.activo]}
        />
        <Tabla
          titulo="Pasivo corriente"
          renglones={e.rubros.PC}
          total={["Total", ...t.pasivoCorriente]}
        />
        <Tabla
          titulo="Pasivo no corriente"
          renglones={e.rubros.PNC}
          total={["Total del pasivo", ...t.pasivo]}
        />
        <div className="flex justify-between border-t-2 border-stone-300 pt-2 font-semibold">
          <span>Patrimonio neto</span>
          <span className="flex gap-6 tabular-nums">
            <span>{pesos(t.patrimonioNeto[0])}</span>
            <span className="text-stone-500">{pesos(t.patrimonioNeto[1])}</span>
          </span>
        </div>
      </section>
      <section className="h-fit space-y-4 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
        <h3 className="font-semibold">Estado de resultados</h3>
        <Tabla
          titulo="Concepto"
          renglones={e.resultados}
          total={[
            "Ganancia (pérdida) del ejercicio",
            e.resultado,
            e.resultados.some((x) => x.anterior !== null)
              ? Math.round(
                  e.resultados.reduce((t, x) => t + (x.anterior ?? 0), 0) * 100,
                ) / 100
              : null,
          ]}
          conAnterior={e.resultados.some((x) => x.anterior !== null)}
        />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <dt className="text-stone-500">Ganancia bruta</dt>
          <dd className="cifra">{pesos(e.gananciaBruta)}</dd>
          <dt className="text-stone-500">Antes del impuesto</dt>
          <dd className="cifra">{pesos(e.resultadoAntesDeImpuesto)}</dd>
          {e.reexpresion && (
            <>
              <dt className="text-stone-500">RECPAM incluido</dt>
              <dd className="cifra">{pesos(e.reexpresion.recpam)}</dd>
            </>
          )}
          <dt className="text-stone-500">Ventas</dt>
          <dd className="cifra">{pesos(r("ventas"))}</dd>
        </dl>
        <h3 className="pt-2 font-semibold">Flujo de efectivo</h3>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <dt className="text-stone-500">Efectivo al inicio</dt>
          <dd className="cifra">{pesos(e.flujo.inicio)}</dd>
          <dt className="text-stone-500">Efectivo al cierre</dt>
          <dd className="cifra">{pesos(e.flujo.cierre)}</dd>
          {e.enMonedaHomogenea && (
            <>
              <dt className="text-stone-500">Efecto de la inflación</dt>
              <dd className="cifra">{pesos(e.flujo.resultadosDelEfectivo)}</dd>
            </>
          )}
        </dl>
      </section>
    </div>
  );
}

/** Detalle de la reexpresión contable: índices, ajuste por cuenta, RECPAM y asiento. */
function AjusteContable({
  e,
  homogenea,
}: {
  e: EstadosContables;
  homogenea: boolean;
}) {
  const r = e.reexpresion;
  if (!homogenea || !r)
    return (
      <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Los estados están en cifras históricas. Activá “En moneda homogénea” en
        Estados contables para ver el ajuste.
      </p>
    );
  const filas = [...r.ajustes.entries()]
    .filter(([, a]) => a)
    .map(([codigo, ajuste]) => {
      const reexpresado = e.saldos.get(codigo) ?? 0;
      return { codigo, ajuste, reexpresado, historico: reexpresado - ajuste };
    });
  return (
    <div className="space-y-4">
      <div className="grid gap-3 text-sm sm:grid-cols-4">
        {(
          [
            [
              "Índice cierre anterior",
              `${r.indiceInicio.valor.toLocaleString("es-AR")} (${nombreMes(r.indiceInicio.mes)})`,
            ],
            [
              "Índice de cierre",
              `${r.indiceCierre.valor.toLocaleString("es-AR")} (${nombreMes(r.indiceCierre.mes)})${r.indiceCierre.estimado ? " *" : ""}`,
            ],
            ["Coeficiente de inicio", r.coeficienteInicio.toFixed(4)],
            ["RECPAM del ejercicio", pesos(r.recpam)],
          ] as const
        ).map(([t, v]) => (
          <div
            key={t}
            className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-sm"
          >
            <div className="text-stone-500">{t}</div>
            <div className="mt-0.5 font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      {r.indiceCierre.estimado && (
        <p className="text-xs text-amber-700">
          * Todavía no está el índice del mes de cierre: se usó el último
          publicado.
        </p>
      )}
      <section className="overflow-x-auto rounded-2xl border border-stone-200/80 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-3 py-2">Cuenta</th>
              <th className="px-3 py-2 text-right">Saldo histórico</th>
              <th className="px-3 py-2 text-right">Ajuste</th>
              <th className="px-3 py-2 text-right">Saldo reexpresado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {filas.map((f) => (
              <tr key={f.codigo}>
                <td className="px-3 py-1.5">
                  <span className="text-stone-400 tabular-nums">
                    {f.codigo}
                  </span>{" "}
                  {nombreCuenta(f.codigo)}
                </td>
                <td className="cifra px-3 py-1.5">{pesos(f.historico)}</td>
                <td className="cifra px-3 py-1.5">{pesos(f.ajuste)}</td>
                <td className="cifra px-3 py-1.5">{pesos(f.reexpresado)}</td>
              </tr>
            ))}
            <tr className="bg-stone-50 font-semibold">
              <td className="px-3 py-1.5">RECPAM (contrapartida)</td>
              <td />
              <td className="cifra px-3 py-1.5">{pesos(-r.recpam)}</td>
              <td />
            </tr>
          </tbody>
        </table>
        <p className="border-t border-stone-200 px-4 py-2 text-xs text-stone-500">
          Saldos positivos = deudores, negativos = acreedores. El capital queda
          a valor nominal y su reexpresión va a “Ajuste de capital”. El asiento
          y los índices también salen en la hoja “Ajuste por inflación” del
          Excel de estados contables.
        </p>
      </section>
    </div>
  );
}

/** Balance (anual o intermedio) en PDF con el logo, para presentar al cliente. */
function BotonPdfBalance({
  estados,
  empresa,
  intermedio,
}: {
  estados: EstadosContables;
  empresa: Empresa;
  intermedio: boolean;
}) {
  const [armando, setArmando] = useState(false);
  return (
    <button
      type="button"
      disabled={armando}
      onClick={async () => {
        setArmando(true);
        try {
          const g = await import("@/lib/informes/gestion");
          const { descargar } = await import("@/lib/informes/informe");
          const { logosInforme } = await import("@/lib/informes/logos");
          const logo = await logosInforme();
          descargar(
            await g.pdfBalance(
              {
                empresa: empresa.razon_social,
                cuit: empresa.cuit,
                generado: new Date().toLocaleDateString("en-CA"),
                e: estados,
                intermedio,
              },
              logo.pdf,
            ),
            `Balance_${empresa.razon_social
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/[^\w]+/g, "_")}_${estados.cierre}.pdf`,
          );
        } finally {
          setArmando(false);
        }
      }}
      className="rounded-md border border-marca px-4 py-2 font-medium text-marca hover:bg-marca-claro disabled:opacity-50"
    >
      {armando ? "Armando el PDF…" : "⬇ Resumen para el cliente (PDF con logo)"}
    </button>
  );
}

/** Producción en proceso al cierre según las órdenes de trabajo sin terminar y su avance. */
function ProduccionEnProceso({
  ordenes,
  avances,
  onAvance,
  onUsar,
}: {
  ordenes: OrdenTrabajo[];
  avances: Record<string, number>;
  onAvance: (id: string, avance: number) => void;
  onUsar: (total: number) => void;
}) {
  const avanceDe = (o: OrdenTrabajo) => avances[o.id ?? ""] ?? 50;
  const valor = (o: OrdenTrabajo) =>
    Math.round(((o.materiales * avanceDe(o)) / 100) * 100) / 100;
  const total =
    Math.round(ordenes.reduce((t, o) => t + valor(o), 0) * 100) / 100;
  if (!ordenes.length) return null;
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-sm">
      <div className="font-medium text-amber-950">
        Productos en proceso según las órdenes de trabajo
      </div>
      <p className="mt-0.5 text-xs text-amber-900">
        Materiales de cada orden sin terminar por su avance al cierre. Sumá a
        mano la mano de obra y los gastos de fabricación aplicados, si
        corresponde.
      </p>
      <ul className="mt-2 divide-y divide-amber-100">
        {ordenes.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center gap-2 py-1.5">
            <span className="min-w-0 flex-1 truncate">
              {o.numero} · {o.cliente || "—"}
              {o.detalle ? ` · ${o.detalle}` : ""}
              <span className="block text-xs text-stone-500">
                {o.estado} · materiales {pesos(o.materiales)}
              </span>
            </span>
            <label className="flex items-center gap-1 text-xs">
              Avance
              <input
                aria-label={`Avance de ${o.numero}`}
                inputMode="numeric"
                value={avanceDe(o)}
                onChange={(e) =>
                  onAvance(
                    o.id ?? "",
                    Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                  )
                }
                className="w-14 rounded-md border border-stone-300 px-1.5 py-0.5 text-right"
              />
              %
            </label>
            <span className="w-28 text-right tabular-nums">
              {pesos(valor(o))}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span>
          Total: <strong className="tabular-nums">$ {pesos(total)}</strong>
        </span>
        <button
          type="button"
          onClick={() => onUsar(total)}
          className="rounded-md bg-marca px-3 py-1.5 text-xs font-medium text-white"
        >
          Usar en Productos en proceso
        </button>
      </div>
    </div>
  );
}

export function Balance({
  repo,
  empresa,
  asientos,
  inventarios = [],
  iniciales,
  modo = "estados",
  cierre: cierreElegido,
  onCierre,
  onIniciales,
}: {
  repo?: Repositorio;
  empresa: Empresa;
  asientos: Asiento[];
  /** Conteos de stock: el de la fecha de cierre se usa si no se cargó otro valor a mano. */
  inventarios?: Inventario[];
  iniciales: SaldosIniciales;
  /** Estados contables o papel de trabajo del ajuste por inflación impositivo. */
  modo?: "estados" | "axi" | "rt6" | "cierre";
  /** Para "cerrar el ejercicio y abrir el siguiente". */
  onIniciales?: (s: SaldosIniciales) => void;
  /** Fecha de cierre elegida en la barra de Contabilidad (anual o intermedio). */
  cierre?: string;
  onCierre?: (fecha: string) => void;
}) {
  const [cierreLocal, setCierreLocal] = useState(() =>
    cierreSugerido(iniciales.fecha),
  );
  const cierre = cierreElegido || cierreLocal;
  const setCierre = onCierre ?? setCierreLocal;
  const [homogenea, setHomogenea] = useState(true);
  const [indices, setIndices] = useState<Indices>(INDICES_FACPCE);
  const [datos, setDatos] = useState<DatosCierre>({});
  /** El estudio ya cambió algo en pantalla (para no pisarlo con lo que llega guardado). */
  const tocado = useRef(false);
  useEffect(() => {
    tocado.current = false;
  }, [cierre]);
  /** Órdenes de trabajo sin terminar (fábricas): se valúan como producción en proceso. */
  const [enCurso, setEnCurso] = useState<OrdenTrabajo[]>([]);
  useEffect(() => {
    if (!repo) return;
    repo
      .ordenesTrabajo(empresa.id)
      .then((l) => setEnCurso(l.filter((o) => o.estado !== "Terminado")))
      .catch(() => setEnCurso([]));
  }, [repo, empresa.id]);
  /** Estados del ejercicio anterior, del balance importado (columna comparativo). */
  const [comparativo, setComparativo] = useState<Comparativo | null>(null);
  useEffect(() => {
    if (!repo || !iniciales.fecha) return;
    repo
      .cierre(empresa.id, iniciales.fecha)
      .then((d) => setComparativo(d?.comparativo ?? null))
      .catch(() => setComparativo(null));
  }, [repo, empresa.id, iniciales.fecha]);
  const [inventario, setInventario] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [descargando, setDescargando] = useState(false);
  const [descargandoPdf, setDescargandoPdf] = useState(false);

  useEffect(() => {
    if (!cierre && iniciales.fecha) setCierre(cierreSugerido(iniciales.fecha));
  }, [iniciales.fecha, cierre, setCierre]);

  useEffect(() => {
    repo?.indices().then(setIndices, (e) => setError(e.message));
  }, [repo]);

  // Lo guardado para este cierre (o, si es nuevo, la carátula del último).
  useEffect(() => {
    if (!repo || !cierre) return;
    let vigente = true;
    (async () => {
      const guardado = await repo.cierre(empresa.id, cierre);
      const base = guardado ?? {
        ...((await repo.ultimoCierre(empresa.id)) ?? {}),
        existenciaFinal: undefined,
      };
      // Si mientras se leía ya se escribió algo en pantalla, no se pisa.
      if (!vigente || tocado.current) return;
      setDatos(base);
      setInventario(
        Object.fromEntries(
          Object.entries(base.existenciaFinal ?? {}).map(([c, v]) => [
            c,
            String(v).replace(".", ","),
          ]),
        ),
      );
    })().catch((e) => setError(e.message));
    return () => {
      vigente = false;
    };
  }, [repo, empresa.id, cierre]);

  const delConteo = useMemo(
    () => existenciaAFecha(inventarios, cierre),
    [inventarios, cierre],
  );
  const existenciaFinal = useMemo(() => {
    const ef: Record<string, number> = {};
    for (const [c, t] of Object.entries(inventario)) {
      const n = numero(t);
      if (n !== null) ef[c] = n;
    }
    // Lo que se escribe a mano reemplaza al conteo solo en esa cuenta.
    return { ...(delConteo ?? {}), ...ef };
  }, [inventario, delConteo]);

  const valido = Boolean(iniciales.fecha && cierre && cierre > iniciales.fecha);
  const calculo = useMemo(() => {
    if (!valido) return { estados: null, problema: null };
    try {
      const e = calcularEstados({
        asientos,
        iniciales,
        cierre,
        indices: homogenea ? indices : null,
        existenciaFinal,
      });
      const anteriores = resultadosAnteriores(
        comparativo,
        e.reexpresion?.coeficienteInicio ?? 1,
      );
      if (anteriores)
        e.resultados = e.resultados.map((r) => ({
          ...r,
          anterior: anteriores[r.clave] ?? r.anterior,
        }));
      return { estados: e, problema: null };
    } catch (e) {
      return {
        estados: null,
        problema: e instanceof Error ? e.message : String(e),
      };
    }
  }, [
    valido,
    asientos,
    iniciales,
    cierre,
    homogenea,
    indices,
    existenciaFinal,
    comparativo,
  ]);
  const estados = calculo.estados;

  async function guardar() {
    if (!repo) return;
    await repo.guardarCierre(empresa.id, cierre, { ...datos, existenciaFinal });
  }

  // Lo que cambia el estudio se guarda solo, un segundo después de dejar de escribir.
  const [sucio, setSucio] = useState(false);
  useEffect(() => {
    if (!sucio || !repo) return;
    const t = setTimeout(() => {
      setSucio(false);
      guardar().catch((e) => setError(e.message));
    }, 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sucio, datos, existenciaFinal]);

  /** El Excel del modelo RT 54 completo (se usa para bajarlo o para pasarlo a PDF). */
  async function armarRT54(): Promise<ArrayBuffer> {
    if (!estados) throw new Error("No hay estados calculados.");
    await guardar();
    const { armarExcelRT54, PLANTILLA_RT54 } =
      await import("@/lib/contabilidad/exportar-rt54");
    const respuesta = await fetch(PLANTILLA_RT54);
    if (!respuesta.ok) throw new Error("No se encontró el modelo RT 54.");
    return armarExcelRT54(
      await respuesta.arrayBuffer(),
      estados,
      {
        razonSocial: empresa.razon_social,
        cuit: empresa.cuit,
        actividad: datos.actividad || empresa.actividad,
        domicilio:
          datos.domicilio ||
          [empresa.domicilio, empresa.localidad, empresa.provincia]
            .filter(Boolean)
            .join(", "),
        ejercicioNumero: datos.ejercicioNumero,
      },
      asientos,
      homogenea ? indices : null,
      comparativo,
    );
  }

  async function pdfRT54() {
    if (!estados) return;
    setDescargandoPdf(true);
    setError(null);
    try {
      const { pdfDesdeExcel } = await import("@/lib/informes/excel-a-pdf");
      const { descargar: bajar } = await import("@/lib/informes/informe");
      const blob = await pdfDesdeExcel(await armarRT54(), {
        pie: `${empresa.razon_social} · Estados contables al ${fechaCorta(cierre)} · Preparado por DC Consultora`,
        excluir: (n) => /ajuste por inflaci/i.test(n),
        cortarEn: /ACLARACI[OÓ]N SOBRE EL MODELO/i,
      });
      bajar(blob, `Estados contables ${empresa.razon_social} ${cierre}.pdf`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setDescargandoPdf(false);
    }
  }

  async function descargar() {
    if (!estados) return;
    setDescargando(true);
    setError(null);
    try {
      const archivo = await armarRT54();
      const url = URL.createObjectURL(
        new Blob([archivo], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `Estados contables ${empresa.razon_social} ${cierre}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setDescargando(false);
    }
  }

  async function subirIndices(archivo: File) {
    setError(null);
    setAviso(null);
    try {
      const nuevos = indicesDesdeFilas(
        await leerXlsx(await archivo.arrayBuffer()),
      );
      const cargados = repo ? await repo.guardarIndices(nuevos) : 0;
      setIndices({ ...indices, ...nuevos });
      setAviso(
        `Índices actualizados hasta ${nombreMes(ultimoMes(nuevos) ?? "")}${cargados ? ` (${cargados} meses nuevos o corregidos)` : ""}.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const ultimo = ultimoMes(indices);
  const r = estados?.reexpresion;

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-semibold">
          {modo === "axi"
            ? "Ajuste por inflación impositivo"
            : modo === "rt6"
              ? "Ajuste por inflación contable (RT 6)"
              : modo === "cierre"
                ? "Cierre del ejercicio"
                : "Estados contables"}
        </h1>
        <p className="mt-1 max-w-3xl text-stone-600">
          {modo === "axi"
            ? "Papel de trabajo para Ganancias, con el IPC, a la fecha de cierre elegida arriba."
            : modo === "cierre"
              ? "Asientos de ajuste, refundición y cierre a la fecha de cierre, con los mismos saldos del balance. Al final, se cierra el ejercicio y se abre el siguiente."
              : modo === "rt6"
                ? "Reexpresión de los estados en moneda de cierre con los índices FACPCE: cuánto se ajusta cada cuenta no monetaria, el RECPAM y el asiento. Es el mismo ajuste que va en el balance."
                : "Balance anual o intermedio (según la fecha de cierre de arriba) con el modelo de la RT 54: situación patrimonial, resultados, evolución del patrimonio neto, flujo de efectivo, anexos y notas, en moneda homogénea (RT 6) con los índices de la FACPCE."}
        </p>
      </section>

      {!iniciales.fecha ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Primero cargá los saldos del último balance en Contabilidad → “Saldos
          de inicio”. Son el punto de partida del ejercicio.
        </p>
      ) : (
        <div
          className="grid gap-4 lg:grid-cols-3"
          hidden={modo !== "estados" && modo !== "cierre"}
        >
          <section className="space-y-3 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
            <h3 className="font-semibold">Ejercicio</h3>
            <p className="text-sm text-stone-600">
              Inicia el día siguiente al último balance (
              {fechaCorta(iniciales.fecha)}).
            </p>
            <label className="block text-sm">
              <span className="text-stone-600">Fecha de cierre</span>
              <input
                id="balance-cierre"
                type="date"
                value={cierre}
                min={iniciales.fecha}
                onChange={(e) => setCierre(e.target.value)}
                className="mt-1 block w-full rounded-md border border-stone-300 px-3 py-2"
              />
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input
                id="balance-homogenea"
                type="checkbox"
                checked={homogenea}
                onChange={(e) => setHomogenea(e.target.checked)}
                className="mt-1"
              />
              <span>
                En moneda homogénea (ajuste por inflación, RT 6)
                {homogenea && r && (
                  <span className="block text-xs text-stone-500">
                    Coeficiente {r.coeficienteInicio.toFixed(4)} · índice{" "}
                    {nombreMes(r.indiceInicio.mes)} a{" "}
                    {nombreMes(r.indiceCierre.mes)}
                  </span>
                )}
              </span>
            </label>
            {homogenea && r?.indiceCierre.estimado && (
              <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">
                Todavía no está el índice del mes de cierre: se usó el de{" "}
                {nombreMes(r.indiceCierre.mes)}. Cuando la FACPCE lo publique,
                subí el archivo nuevo abajo.
              </p>
            )}
          </section>

          <section className="space-y-3 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
            <h3 className="font-semibold">Inventario final</h3>
            <p className="text-sm text-stone-600">
              Valor de las existencias al cierre. El costo de lo vendido se
              calcula con la diferencia de inventarios.
            </p>
            {delConteo && !Object.values(inventario).some((t) => t.trim()) && (
              <p className="rounded-md bg-emerald-50 p-2 text-xs text-emerald-800">
                Se toma el inventario cargado al {fechaCorta(cierre)} en
                Inventarios. Si escribís un valor acá, se usa el tuyo.
              </p>
            )}
            {enCurso.length > 0 && (
              <ProduccionEnProceso
                ordenes={enCurso.filter((o) => !cierre || o.fecha <= cierre)}
                avances={datos.avancesOT ?? {}}
                onAvance={(id, v) => {
                  setDatos({
                    ...datos,
                    avancesOT: { ...(datos.avancesOT ?? {}), [id]: v },
                  });
                  tocado.current = true;
                  setSucio(true);
                }}
                onUsar={(total) => {
                  setInventario({
                    ...inventario,
                    "1.1.05.003": total.toLocaleString("es-AR", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }),
                  });
                  tocado.current = true;
                  setSucio(true);
                }}
              />
            )}
            {BIENES_DE_CAMBIO.map((c) => (
              <label key={c} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate text-stone-600">
                  {nombreCuenta(c)}
                </span>
                <input
                  id={`inventario-${c}`}
                  inputMode="decimal"
                  value={inventario[c] ?? ""}
                  onChange={(e) => {
                    setInventario({ ...inventario, [c]: e.target.value });
                    tocado.current = true;
                    setSucio(true);
                  }}
                  placeholder={
                    delConteo?.[c]
                      ? delConteo[c].toLocaleString("es-AR")
                      : "0,00"
                  }
                  className="w-36 rounded-md border border-stone-300 px-2 py-1 text-right tabular-nums"
                />
              </label>
            ))}
          </section>

          <section className="space-y-3 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
            <h3 className="font-semibold">Carátula</h3>
            {(
              [
                ["actividad", "Actividad principal"],
                ["domicilio", "Domicilio legal"],
                ["ejercicioNumero", "Ejercicio económico Nº"],
              ] as const
            ).map(([campo, etiqueta]) => (
              <label key={campo} className="block text-sm">
                <span className="text-stone-600">{etiqueta}</span>
                <input
                  id={`caratula-${campo}`}
                  value={datos[campo] ?? ""}
                  onChange={(e) => {
                    setDatos({ ...datos, [campo]: e.target.value });
                    tocado.current = true;
                    setSucio(true);
                  }}
                  className="mt-1 block w-full rounded-md border border-stone-300 px-3 py-1.5"
                />
              </label>
            ))}
          </section>
        </div>
      )}

      {estados && modo === "cierre" && (
        <CierreEjercicio
          e={estados}
          onIniciales={onIniciales}
          puedeCerrar={Boolean(onIniciales)}
        />
      )}
      {estados && modo === "rt6" && (
        <AjusteContable e={estados} homogenea={homogenea} />
      )}
      {estados && modo === "axi" && (
        <AxiImpositivo
          asientos={asientos}
          iniciales={iniciales}
          cierre={cierre}
          indices={indices}
          correcciones={datos.axi ?? {}}
          onCorrecciones={(axi) => {
            setDatos({ ...datos, axi });
            tocado.current = true;
            setSucio(true);
          }}
          empresa={empresa.razon_social}
        />
      )}
      {estados && modo === "estados" && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={descargar}
              disabled={descargando}
              className="rounded-md bg-marca px-4 py-2 font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {descargando
                ? "Armando el Excel…"
                : "Descargar estados contables (Excel, modelo RT 54)"}
            </button>
            <button
              type="button"
              onClick={pdfRT54}
              disabled={descargandoPdf}
              className="rounded-md bg-marca px-4 py-2 font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {descargandoPdf
                ? "Armando el PDF…"
                : "Descargar estados contables (PDF, modelo RT 54)"}
            </button>
            <BotonPdfBalance
              estados={estados}
              empresa={empresa}
              intermedio={cierre < cierreSugerido(iniciales.fecha)}
            />
            {estados.diferencia !== 0 && (
              <span className="text-sm text-amber-700">
                ⚠ El activo no iguala al pasivo más el patrimonio neto (
                {pesos(estados.diferencia)}): revisá los saldos de inicio.
              </span>
            )}
          </div>
          <Vista e={estados} />
        </>
      )}

      <section className="rounded-2xl border border-stone-200/80 bg-white p-5 text-sm shadow-sm">
        <h3 className="font-semibold">Índices de inflación (FACPCE)</h3>
        <p className="mt-1 text-stone-600">
          IPC nacional empalmado con IPIM (Res. JG 539/18). Cargado hasta{" "}
          <strong>{ultimo ? nombreMes(ultimo) : "—"}</strong>
          {ultimo && ` (${indices[ultimo].toLocaleString("es-AR")})`}. Cada mes
          bajá el Excel nuevo de la FACPCE y subilo acá.
        </p>
        <input
          id="subir-indices"
          type="file"
          accept=".xlsx"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) subirIndices(f);
            e.target.value = "";
          }}
          className="mt-2 block text-sm"
        />
        {aviso && <p className="mt-2 text-emerald-700">{aviso}</p>}
      </section>
      {(error ?? calculo.problema) && (
        <p className="text-sm text-red-700">{error ?? calculo.problema}</p>
      )}
    </div>
  );
}
