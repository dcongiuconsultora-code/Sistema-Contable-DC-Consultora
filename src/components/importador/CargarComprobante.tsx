"use client";

import { useState } from "react";
import { Modal } from "@/components/Modal";
import {
  type DatosManuales,
  TIPOS_MANUALES,
  comprobanteManual,
  discriminaIva,
  erroresManual,
  totalManual,
} from "@/lib/arca/manual";
import type { Comprobante, Operacion } from "@/lib/arca/tipos";
import { pesos } from "@/lib/formato";

const campo =
  "mt-0.5 block w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm";

/** "1.234,50", "1234.5" o "350.000" → número. */
function aNumero(t: string) {
  const l = t.replace(/[\s$]/g, "");
  const n = Number(
    l.includes(",")
      ? l.replace(/\./g, "").replace(",", ".")
      : /^-?\d{1,3}(\.\d{3})+$/.test(l)
        ? l.replace(/\./g, "")
        : l,
  );
  return Number.isFinite(n) ? n : 0;
}

function Importe({
  id,
  etiqueta,
  onCambio,
}: {
  id: string;
  etiqueta: string;
  onCambio: (n: number) => void;
}) {
  const [texto, setTexto] = useState("");
  return (
    <label className="block text-xs">
      <span className="text-stone-500">{etiqueta}</span>
      <input
        id={id}
        inputMode="decimal"
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          onCambio(aNumero(e.target.value));
        }}
        className={`${campo} text-right tabular-nums`}
      />
    </label>
  );
}

/** Carga a mano de una factura de venta o de compra que todavía no está en Mis Comprobantes. */
export function CargarComprobante({
  operacion,
  onGuardar,
  onCerrar,
}: {
  operacion: Operacion;
  onGuardar: (c: Comprobante) => Promise<void>;
  onCerrar: () => void;
}) {
  const venta = operacion === "ventas";
  const [d, setD] = useState<DatosManuales>({
    fecha: new Date().toLocaleDateString("en-CA"),
    tipoCodigo: venta ? 6 : 1,
    puntoVenta: 0,
    numero: 0,
    cuit: "",
    nombre: "",
    neto21: 0,
    neto105: 0,
    neto27: 0,
    noGravado: 0,
    exento: 0,
    otrosTributos: 0,
    totalSinIva: 0,
  });
  const [errores, setErrores] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  const cambiar = (c: Partial<DatosManuales>) => setD((x) => ({ ...x, ...c }));
  const conIva = discriminaIva(d.tipoCodigo, operacion);

  return (
    <Modal
      titulo={venta ? "Cargar una venta a mano" : "Cargar una compra a mano"}
      subtitulo="Para un comprobante que todavía no está en Mis Comprobantes de ARCA. Si después se importa el mismo comprobante desde ARCA, no se duplica."
      onCerrar={onCerrar}
      ancho="max-w-2xl"
    >
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const lista = erroresManual(d, operacion);
          setErrores(lista);
          if (lista.length) return;
          setGuardando(true);
          try {
            await onGuardar(comprobanteManual(d, operacion));
          } catch (err) {
            setErrores([err instanceof Error ? err.message : String(err)]);
            setGuardando(false);
          }
        }}
      >
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="block text-xs sm:col-span-2">
            <span className="text-stone-500">Tipo de comprobante</span>
            <select
              id="manual-tipo"
              value={d.tipoCodigo}
              onChange={(e) => cambiar({ tipoCodigo: Number(e.target.value) })}
              className={campo}
            >
              {TIPOS_MANUALES.map(([c, n]) => (
                <option key={c} value={c}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            <span className="text-stone-500">Fecha</span>
            <input
              id="manual-fecha"
              type="date"
              value={d.fecha}
              onChange={(e) => cambiar({ fecha: e.target.value })}
              className={campo}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs">
              <span className="text-stone-500">Punto de venta</span>
              <input
                id="manual-pv"
                inputMode="numeric"
                onChange={(e) =>
                  cambiar({ puntoVenta: Number(e.target.value) || 0 })
                }
                className={`${campo} tabular-nums`}
              />
            </label>
            <label className="block text-xs">
              <span className="text-stone-500">Número</span>
              <input
                id="manual-numero"
                inputMode="numeric"
                onChange={(e) =>
                  cambiar({ numero: Number(e.target.value) || 0 })
                }
                className={`${campo} tabular-nums`}
              />
            </label>
          </div>
          <label className="block text-xs">
            <span className="text-stone-500">
              CUIT del{" "}
              {venta ? "cliente (vacío = consumidor final)" : "proveedor"}
            </span>
            <input
              id="manual-cuit"
              inputMode="numeric"
              value={d.cuit}
              onChange={(e) =>
                cambiar({
                  cuit: e.target.value.replace(/\D/g, "").slice(0, 11),
                })
              }
              className={`${campo} tabular-nums`}
            />
          </label>
          <label className="block text-xs sm:col-span-3">
            <span className="text-stone-500">
              {venta ? "Cliente" : "Proveedor"}
            </span>
            <input
              id="manual-nombre"
              value={d.nombre}
              onChange={(e) => cambiar({ nombre: e.target.value })}
              placeholder={venta ? "Consumidor final" : "Razón social"}
              className={campo}
            />
          </label>
        </div>

        <div className="grid gap-3 rounded-xl bg-stone-50 p-3 sm:grid-cols-3">
          {conIva ? (
            <>
              <Importe
                id="manual-neto21"
                etiqueta="Neto gravado 21 %"
                onCambio={(neto21) => cambiar({ neto21 })}
              />
              <Importe
                id="manual-neto105"
                etiqueta="Neto gravado 10,5 %"
                onCambio={(neto105) => cambiar({ neto105 })}
              />
              <Importe
                id="manual-neto27"
                etiqueta="Neto gravado 27 %"
                onCambio={(neto27) => cambiar({ neto27 })}
              />
              <Importe
                id="manual-no-gravado"
                etiqueta="No gravado"
                onCambio={(noGravado) => cambiar({ noGravado })}
              />
              <Importe
                id="manual-exento"
                etiqueta="Exento"
                onCambio={(exento) => cambiar({ exento })}
              />
            </>
          ) : (
            <div className="sm:col-span-2">
              <Importe
                id="manual-total"
                etiqueta={
                  venta
                    ? "Importe total (sin IVA discriminado)"
                    : "Importe total (no da crédito fiscal)"
                }
                onCambio={(totalSinIva) => cambiar({ totalSinIva })}
              />
            </div>
          )}
          <Importe
            id="manual-otros"
            etiqueta="Percepciones y otros tributos"
            onCambio={(otrosTributos) => cambiar({ otrosTributos })}
          />
        </div>
        <p className="text-right text-sm">
          {conIva && (
            <span className="text-stone-500">
              IVA {pesos(d.neto21 * 0.21 + d.neto105 * 0.105 + d.neto27 * 0.27)}{" "}
              ·{" "}
            </span>
          )}
          <strong>Total $ {pesos(totalManual(d, operacion))}</strong>
        </p>

        {errores.length > 0 && (
          <ul className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {errores.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-md px-4 py-2 text-sm text-stone-600 hover:bg-stone-100"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando}
            className="rounded-md bg-marca px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {guardando ? "Guardando…" : "Guardar comprobante"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
