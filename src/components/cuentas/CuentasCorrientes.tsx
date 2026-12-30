"use client";

import { useState } from "react";
import type { CuentaCorriente, Lado } from "@/lib/cuentas/cuenta-corriente";
import { cuitConGuiones, fechaCorta, pesos } from "@/lib/formato";
import { linkWhatsapp } from "@/lib/avisos/cobranza";
import {
  cantidadPendientes,
  excelPendientes,
  textoPendientes,
} from "@/lib/cuentas/exportar";
import { descargar } from "@/lib/informes/informe";

/** Pago (o cobro) del banco que quedó sin la contraparte real. */
export interface PagoSinIdentificar {
  id: string;
  fecha: string;
  importe: number;
  tipo: string;
  descripcion: string;
}

interface Props {
  /** Cuentas de los que facturan honorarios (se muestran aparte de los proveedores). */
  honorarios?: CuentaCorriente[];
  /** Gastos y servicios (luz, seguros, Consejo Profesional…), aparte de los proveedores. */
  gastos?: CuentaCorriente[];
  /** Pagos del banco registrados sin el proveedor real (el banco no dice a quién se pagó). */
  sinIdentificar?: PagoSinIdentificar[];
  onIdentificar?: (
    id: string,
    a: { nombre: string; cuit: string } | "propia" | "sin_factura",
  ) => Promise<void> | void;
  clientes: CuentaCorriente[];
  proveedores: CuentaCorriente[];
  fechaCorte: string;
  /** Registrar el cobro (clientes) o el pago (proveedores) de lo pendiente. */
  onRegistrar?: (
    cuenta: CuentaCorriente,
    importe: number,
    referencia: string,
  ) => void;
  /** Nombre de la empresa (para la planilla y los mensajes). */
  empresa?: string;
  /** Para consultarle a la empresa por las facturas pendientes (solo el estudio). */
  contacto?: {
    telefono?: string;
    onAvisar?: (asunto: string, texto: string) => Promise<void> | void;
  };
}

function Consultar({
  cuentas,
  lado,
  empresa,
  contacto,
}: {
  cuentas: CuentaCorriente[];
  lado: Lado;
  empresa: string;
  contacto: NonNullable<Props["contacto"]>;
}) {
  const [dias, setDias] = useState(60);
  const [hecho, setHecho] = useState<string | null>(null);
  const cantidad = cantidadPendientes(cuentas, dias);
  const texto = textoPendientes(cuentas, lado, empresa, dias);
  const whatsapp = linkWhatsapp(contacto.telefono, texto);
  const boton =
    "rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-stone-50 disabled:opacity-40";
  return (
    <section className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-sky-950">
          <h3 className="font-semibold">
            Preguntarle a {empresa}{" "}
            {lado === "cliente" ? "si ya cobró" : "si ya pagó"}
          </h3>
          <label className="mt-1 flex flex-wrap items-center gap-2">
            Facturas con
            <select
              aria-label="Antigüedad de las facturas"
              value={dias}
              onChange={(e) => {
                setDias(Number(e.target.value));
                setHecho(null);
              }}
              className="rounded-md border border-sky-200 bg-white px-2 py-1"
            >
              <option value={0}>cualquier antigüedad</option>
              <option value={30}>más de 30 días</option>
              <option value={60}>más de 60 días</option>
              <option value={90}>más de 90 días</option>
            </select>
            <span>
              · <strong>{cantidad}</strong>{" "}
              {cantidad === 1 ? "factura" : "facturas"}
            </span>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          {contacto.onAvisar && (
            <button
              type="button"
              disabled={!cantidad}
              onClick={async () => {
                await contacto.onAvisar!(
                  lado === "cliente"
                    ? "Facturas que figuran sin cobrar"
                    : "Facturas que figuran sin pagar",
                  texto,
                );
                setHecho("✓ Le llegó el aviso en Mensajes");
              }}
              className="rounded-md bg-marca px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
            >
              Avisar por Mensajes
            </button>
          )}
          {whatsapp && cantidad > 0 && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noreferrer"
              className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white"
            >
              WhatsApp
            </a>
          )}
          <button
            type="button"
            disabled={!cantidad}
            onClick={async () => {
              await navigator.clipboard.writeText(texto);
              setHecho("✓ Texto copiado: pegalo en un mail o un chat");
            }}
            className={boton}
          >
            Copiar texto
          </button>
        </div>
      </div>
      {hecho && <p className="mt-2 text-sm text-sky-900">{hecho}</p>}
      {!whatsapp && (
        <p className="mt-2 text-xs text-sky-900/80">
          Para mandarlo por WhatsApp, cargá el teléfono en la ficha del cliente.
        </p>
      )}
    </section>
  );
}

/** Pestañas: los honorarios (profesionales y de directores) van aparte de los proveedores. */
type Pestana = Lado | "honorarios" | "gastos";

const TEXTOS: Record<
  Pestana,
  {
    titulo: string;
    total: string;
    cargo: string;
    abono: string;
    aFavor: string;
  }
> = {
  cliente: {
    titulo: "Clientes",
    total: "Total a cobrar",
    cargo: "Facturado",
    abono: "Cobrado",
    aFavor: "Saldo a favor del cliente",
  },
  proveedor: {
    titulo: "Proveedores",
    total: "Total a pagar",
    cargo: "Facturado",
    abono: "Pagado",
    aFavor: "Saldo a favor nuestro",
  },
  honorarios: {
    titulo: "Honorarios",
    total: "Honorarios a pagar",
    cargo: "Facturado",
    abono: "Pagado",
    aFavor: "Pagado de más",
  },
  gastos: {
    titulo: "Gastos y servicios",
    total: "A pagar",
    cargo: "Facturado",
    abono: "Pagado",
    aFavor: "Pagado de más",
  },
};

function sumar(cuentas: CuentaCorriente[], f: (c: CuentaCorriente) => number) {
  return Math.round(cuentas.reduce((s, c) => s + f(c), 0) * 100) / 100;
}

function Detalle({
  cuenta,
  onCerrar,
  onRegistrar,
}: {
  cuenta: CuentaCorriente;
  onCerrar: () => void;
  onRegistrar?: (
    cuenta: CuentaCorriente,
    importe: number,
    referencia: string,
  ) => void;
}) {
  const verbo = cuenta.lado === "cliente" ? "Cobrar" : "Pagar";
  const t = TEXTOS[cuenta.lado];
  return (
    <section className="overflow-hidden rounded-xl border-2 border-marca bg-white shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 px-4 py-3">
        <div>
          <h3 className="font-semibold">{cuenta.nombre}</h3>
          <p className="text-sm text-stone-500">
            {cuenta.cuit
              ? `CUIT ${cuitConGuiones(cuenta.cuit)}`
              : "Sin CUIT: cargado solo por nombre"}
          </p>
        </div>
        <div className="text-right">
          <div className="text-xs uppercase tracking-wide text-stone-500">
            Saldo
          </div>
          <div
            className={`cifra text-xl font-semibold ${cuenta.saldo < 0 ? "text-emerald-700" : ""}`}
          >
            {pesos(cuenta.saldo)}
          </div>
          {cuenta.saldo < 0 && (
            <div className="text-xs text-emerald-700">{t.aFavor}</div>
          )}
        </div>
      </div>

      {cuenta.pendientes.length > 0 && (
        <div className="border-b border-stone-200 px-4 py-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">Comprobantes pendientes</h4>
            {onRegistrar && cuenta.saldo > 0 && (
              <button
                type="button"
                onClick={() =>
                  onRegistrar(
                    cuenta,
                    cuenta.saldo,
                    cuenta.pendientes.length === 1
                      ? cuenta.pendientes[0].descripcion
                      : `saldo (${cuenta.pendientes.length} comprobantes)`,
                  )
                }
                className="rounded-md bg-marca px-3 py-1 text-xs font-medium text-white hover:opacity-90"
              >
                {verbo} todo el saldo ({pesos(cuenta.saldo)})
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="py-1 pr-3">Fecha</th>
                  <th className="py-1 pr-3">Comprobante</th>
                  <th className="py-1 pr-3 text-right">Total</th>
                  <th className="py-1 pr-3 text-right">Pendiente</th>
                  <th className="py-1 text-right">Días</th>
                  {onRegistrar && <th />}
                </tr>
              </thead>
              <tbody>
                {cuenta.pendientes.map((p) => (
                  <tr key={p.descripcion + p.fecha}>
                    <td className="py-1 pr-3">{fechaCorta(p.fecha)}</td>
                    <td className="py-1 pr-3">{p.descripcion}</td>
                    <td className="cifra py-1 pr-3">{pesos(p.total)}</td>
                    <td className="cifra py-1 pr-3 font-medium">
                      {pesos(p.pendiente)}
                    </td>
                    <td
                      className={`cifra py-1 ${p.dias > 60 ? "font-medium text-red-700" : p.dias > 30 ? "text-amber-700" : ""}`}
                    >
                      {p.dias}
                    </td>
                    {onRegistrar && (
                      <td className="py-1 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onRegistrar(cuenta, p.pendiente, p.descripcion)
                          }
                          className="whitespace-nowrap rounded-md border border-marca px-2 py-0.5 text-xs font-medium text-marca hover:bg-marca-claro"
                        >
                          {verbo}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="max-h-[32rem] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-2">Fecha</th>
              <th className="px-4 py-2">Concepto</th>
              <th className="px-4 py-2 text-right">{t.cargo}</th>
              <th className="px-4 py-2 text-right">{t.abono}</th>
              <th className="px-4 py-2 text-right">Saldo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {cuenta.items.map((i, n) => (
              <tr key={n}>
                <td className="whitespace-nowrap px-4 py-2">
                  {fechaCorta(i.fecha)}
                </td>
                <td className="px-4 py-2">
                  {i.descripcion}
                  <span className="ml-2 text-xs text-stone-500">
                    {i.origen === "Cliente"
                      ? "cargado por el cliente"
                      : i.origen === "Banco"
                        ? "desde el banco"
                        : i.origen === "Ticket"
                          ? "ticket"
                          : "ARCA"}
                  </span>
                  {i.sinAprobar && (
                    <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs text-sky-800">
                      sin aprobar
                    </span>
                  )}
                </td>
                <td className="cifra px-4 py-2">
                  {i.cargo ? pesos(i.cargo) : ""}
                </td>
                <td className="cifra px-4 py-2">
                  {i.abono ? pesos(i.abono) : ""}
                </td>
                <td className="cifra px-4 py-2 font-medium">
                  {pesos(i.saldo)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="border-t border-stone-200 px-4 py-2 text-right">
        <button
          type="button"
          onClick={onCerrar}
          className="rounded-md px-3 py-1.5 text-sm text-stone-600 hover:bg-stone-100"
        >
          Cerrar
        </button>
      </div>
    </section>
  );
}

function SinIdentificar({
  lista,
  proveedores,
  onIdentificar,
  lado = "proveedor",
}: {
  lado?: Lado;
  lista: PagoSinIdentificar[];
  proveedores: CuentaCorriente[];
  onIdentificar: NonNullable<Props["onIdentificar"]>;
}) {
  const [elegido, setElegido] = useState<Record<string, string>>({});
  const opciones = [...proveedores]
    .filter((p) => p.cuit)
    .sort((a, b) => b.saldo - a.saldo);
  const buscar = (texto: string) =>
    opciones.find(
      (p) =>
        `${p.nombre} (${cuitConGuiones(p.cuit)})` === texto ||
        p.cuit === texto.replace(/\D/g, ""),
    );
  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
      <h3 className="font-semibold text-amber-950">
        {lado === "cliente"
          ? `Cobros del banco sin cliente (${lista.length})`
          : `Pagos del banco sin proveedor (${lista.length})`}
      </h3>
      {lado === "cliente" ? (
        <p className="mt-1 text-sm text-amber-900">
          Transferencias y cheques recibidos de empresas que no son clientes
          conocidos (a veces paga otra empresa por el cliente). Mientras no se
          asignen, no descuentan lo que deben los clientes. Elegí de qué cliente
          es cada uno: la lista muestra lo que debe cada uno.
        </p>
      ) : (
        <p className="mt-1 text-sm text-amber-900">
          Cheques y transferencias en los que el banco no dice a quién se le
          pagó: los que no se registraron y los que quedaron con un nombre que
          no es de ningún proveedor. Mientras tanto no descuentan deuda. Elegí a
          qué proveedor corresponde cada uno.
        </p>
      )}
      <datalist id="proveedores-deuda">
        {opciones.map((p) => (
          <option
            key={p.cuit}
            value={`${p.nombre} (${cuitConGuiones(p.cuit)})`}
          >
            debe {pesos(p.saldo)}
          </option>
        ))}
      </datalist>
      <ul className="mt-2 divide-y divide-amber-100 text-sm">
        {lista.map((m) => {
          const p = buscar(elegido[m.id] ?? "");
          return (
            <li key={m.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="w-24 tabular-nums text-stone-600">
                {fechaCorta(m.fecha)}
              </span>
              <span className="w-32 text-right font-medium tabular-nums">
                {pesos(m.importe)}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-stone-500">
                {m.tipo === "cobro"
                  ? "Cobro · "
                  : m.tipo === "banco" || m.tipo === "banco_cobro"
                    ? "Sin registrar · "
                    : m.tipo === "sin_factura"
                      ? "Sin factura · "
                      : ""}
                {m.descripcion}
              </span>
              <input
                aria-label={`${lado === "cliente" ? "Cliente del cobro" : "Proveedor del pago"} del ${fechaCorta(m.fecha)}`}
                list="proveedores-deuda"
                value={elegido[m.id] ?? ""}
                onChange={(e) =>
                  setElegido({ ...elegido, [m.id]: e.target.value })
                }
                placeholder={lado === "cliente" ? "Cliente…" : "Proveedor…"}
                className="w-64 rounded-md border border-stone-300 px-2 py-1 text-sm"
              />
              <button
                type="button"
                disabled={!p}
                onClick={() =>
                  p && onIdentificar(m.id, { nombre: p.nombre, cuit: p.cuit })
                }
                className="rounded-md bg-marca px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40"
              >
                Asignar
              </button>
              {m.tipo === "sin_factura" && (
                <button
                  type="button"
                  onClick={() => onIdentificar(m.id, "sin_factura")}
                  className="rounded-md border border-stone-300 bg-white px-2.5 py-1 text-xs"
                  title="Compra de contado con ticket o sin factura a nombre de la empresa: va directo a Compras"
                >
                  Compra sin factura
                </button>
              )}
              <button
                type="button"
                onClick={() => onIdentificar(m.id, "propia")}
                className="rounded-md border border-stone-300 bg-white px-2.5 py-1 text-xs"
                title="Transferencia entre cuentas de la misma empresa"
              >
                Es entre cuentas propias
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function CuentasCorrientes({
  clientes,
  proveedores,
  fechaCorte,
  onRegistrar,
  empresa = "la empresa",
  contacto,
  sinIdentificar = [],
  onIdentificar,
  honorarios = [],
  gastos = [],
}: Props) {
  const [pestana, setLado] = useState<Pestana>("cliente");
  const lado: Lado = pestana === "cliente" ? "cliente" : "proveedor";
  const [abierta, setAbierta] = useState<string | null>(null);
  const [soloConSaldo, setSoloConSaldo] = useState(true);
  const listas: Record<Pestana, CuentaCorriente[]> = {
    cliente: clientes,
    proveedor: proveedores,
    honorarios,
    gastos,
  };
  const cuentas = listas[pestana];
  const t = TEXTOS[pestana];
  const visibles = cuentas.filter(
    (c) => !soloConSaldo || Math.abs(c.saldo) > 0.005,
  );
  const detalle = cuentas.find((c) => c.clave === abierta) ?? null;

  const total = sumar(cuentas, (c) => Math.max(0, c.saldo));
  const mas30 = sumar(
    cuentas,
    (c) => c.antiguedad.hasta60 + c.antiguedad.hasta90 + c.antiguedad.mas90,
  );
  const mas90 = sumar(cuentas, (c) => c.antiguedad.mas90);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg bg-stone-200/70 p-1 text-sm">
          {(
            [
              "cliente",
              "proveedor",
              ...(honorarios.length ? ["honorarios"] : []),
              ...(gastos.length ? ["gastos"] : []),
            ] as Pestana[]
          ).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => {
                setLado(l);
                setAbierta(null);
              }}
              className={`rounded-md px-3 py-1.5 font-medium ${pestana === l ? "bg-white text-marca shadow-sm" : "text-stone-600"}`}
            >
              {TEXTOS[l].titulo} ({listas[l].length})
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-stone-600">
          <input
            id="solo-con-saldo"
            type="checkbox"
            checked={soloConSaldo}
            onChange={(e) => setSoloConSaldo(e.target.checked)}
          />
          Solo con saldo
        </label>
        <button
          type="button"
          disabled={!cuentas.some((c) => Math.abs(c.saldo) > 0.005)}
          onClick={async () =>
            descargar(
              await excelPendientes(cuentas, lado, empresa, fechaCorte),
              `${lado === "cliente" ? "Clientes sin cobrar" : "Proveedores sin pagar"} ${empresa}.xlsx`,
            )
          }
          className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-stone-50 disabled:opacity-40"
        >
          ⬇ Descargar Excel
        </button>
      </div>

      {contacto && cuentas.some((c) => c.saldo > 0.005) && (
        <Consultar
          cuentas={cuentas}
          lado={lado}
          empresa={empresa}
          contacto={contacto}
        />
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          [t.total, total, ""],
          ["Con más de 30 días", mas30, "text-amber-700"],
          ["Con más de 90 días", mas90, "text-red-700"],
        ].map(([titulo, valor, clase]) => (
          <div
            key={titulo as string}
            className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-sm"
          >
            <div className="text-xs uppercase tracking-wide text-stone-500">
              {titulo}
            </div>
            <div
              className={`cifra mt-1 text-left text-xl font-semibold ${clase}`}
            >
              {pesos(valor as number)}
            </div>
          </div>
        ))}
      </section>

      {pestana === "gastos" && (
        <p className="rounded-xl border border-stone-200 bg-white p-3 text-sm text-stone-600">
          Los que facturan gastos y servicios (luz, gas, teléfono, seguros,
          Consejo Profesional…): no son proveedores de mercadería. La factura va
          al gasto contra Acreedores comerciales varios y el pago la cancela. Se
          definen en Impuestos → Libro IVA Compras → «Cuenta de cada proveedor»,
          eligiendo la cuenta de gasto. Los bancos no aparecen: sus comisiones
          ya las registra el resumen bancario.
        </p>
      )}

      {pestana === "honorarios" && (
        <p className="rounded-xl border border-stone-200 bg-white p-3 text-sm text-stone-600">
          Profesionales y directores que facturan honorarios: no son
          proveedores. La factura va a Honorarios a pagar (o Honorarios de
          directores a pagar) y el pago la cancela. Se definen en Impuestos →
          Libro IVA Compras → «Cuenta de cada proveedor»: 5.3.01.005 Honorarios
          profesionales o 5.3.01.006 Honorarios de directores.
        </p>
      )}

      {(pestana === "cliente" || pestana === "proveedor") &&
        onIdentificar &&
        (() => {
          const deEste = sinIdentificar.filter(
            (m) => (m.tipo === "banco_cobro") === (pestana === "cliente"),
          );
          return deEste.length > 0 ? (
            <SinIdentificar
              key={pestana}
              lado={lado}
              lista={deEste}
              proveedores={
                pestana === "cliente"
                  ? clientes
                  : [...proveedores, ...honorarios, ...gastos]
              }
              onIdentificar={onIdentificar}
            />
          ) : null;
        })()}

      {detalle && (
        <Detalle
          cuenta={detalle}
          onCerrar={() => setAbierta(null)}
          onRegistrar={onRegistrar}
        />
      )}

      <section className="overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-sm">
        {visibles.length === 0 ? (
          <p className="p-6 text-sm text-stone-500">
            {cuentas.length === 0
              ? `Todavía no hay ${lado === "cliente" ? "clientes" : "proveedores"}: se arman con Mis Comprobantes de ARCA, los tickets y los cobros y pagos cargados.`
              : "No hay cuentas con saldo."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-4 py-2">
                    {lado === "cliente" ? "Cliente" : "Proveedor"}
                  </th>
                  <th className="px-4 py-2 text-right">Hasta 30 días</th>
                  <th className="px-4 py-2 text-right">31 a 60</th>
                  <th className="px-4 py-2 text-right">61 a 90</th>
                  <th className="px-4 py-2 text-right">Más de 90</th>
                  <th className="px-4 py-2 text-right">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {visibles.map((c) => (
                  <tr
                    key={c.clave}
                    onClick={() =>
                      setAbierta(c.clave === abierta ? null : c.clave)
                    }
                    className={`cursor-pointer hover:bg-stone-50 ${c.clave === abierta ? "bg-marca-claro" : ""}`}
                  >
                    <td className="px-4 py-2">
                      <div className="font-medium">{c.nombre}</div>
                      <div className="text-xs text-stone-500">
                        {c.cuit ? cuitConGuiones(c.cuit) : "sin CUIT"}
                      </div>
                    </td>
                    <td className="cifra px-4 py-2">
                      {c.antiguedad.hasta30 ? pesos(c.antiguedad.hasta30) : ""}
                    </td>
                    <td className="cifra px-4 py-2">
                      {c.antiguedad.hasta60 ? pesos(c.antiguedad.hasta60) : ""}
                    </td>
                    <td className="cifra px-4 py-2 text-amber-700">
                      {c.antiguedad.hasta90 ? pesos(c.antiguedad.hasta90) : ""}
                    </td>
                    <td className="cifra px-4 py-2 text-red-700">
                      {c.antiguedad.mas90 ? pesos(c.antiguedad.mas90) : ""}
                    </td>
                    <td
                      className={`cifra px-4 py-2 font-semibold ${c.saldo < 0 ? "text-emerald-700" : ""}`}
                    >
                      {pesos(c.saldo)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="border-t border-stone-200 px-4 py-2 text-xs text-stone-500">
          Antigüedad al {fechaCorta(fechaCorte)}. Los cobros y pagos cancelan
          primero los comprobantes más viejos. Hacé clic en una fila para ver el
          detalle.
        </p>
      </section>
    </div>
  );
}
