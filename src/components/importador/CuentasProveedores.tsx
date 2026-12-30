"use client";

import { useMemo, useState } from "react";
import type { Comprobante } from "@/lib/arca/tipos";
import {
  type CuentasProveedor,
  YA_EN_BANCO,
  proveedoresDeCompras,
  textoCuenta,
} from "@/lib/contabilidad/cuentas-proveedor";
import { cuitConGuiones, pesos } from "@/lib/formato";
import type { Movimiento } from "@/lib/movimientos/tipos";
import { PLAN_MODELO, etiquetaCuenta, nombreCuenta } from "@/lib/plan/plan";

// Las facturas de compra pueden ir a costo, gastos o bienes de uso.
const OPCIONES = PLAN_MODELO.filter(
  (c) =>
    c.imputable &&
    (c.codigo.startsWith("5.") ||
      c.codigo.startsWith("1.1.05") ||
      c.codigo.startsWith("1.2.05") ||
      c.codigo.startsWith("1.2.06")),
);
const POR_DEFECTO = "5.1.01.004";

/** Cuenta de gasto de cada proveedor de las compras, con sugerencias. */
export function CuentasProveedores({
  compras,
  movimientos,
  asignadas,
  puedeEditar,
  onGuardar,
  materiaPrima,
}: {
  compras: Comprobante[];
  movimientos: Movimiento[];
  asignadas: CuentasProveedor;
  puedeEditar: boolean;
  onGuardar: (cambios: Record<string, string | null>) => Promise<void>;
  /** CUIT de los proveedores de la unidad que fabrica (se les sugiere materia prima). */
  materiaPrima?: Set<string>;
}) {
  const [filtro, setFiltro] = useState<"todos" | "sugeridos" | "sin">("todos");
  const [buscar, setBuscar] = useState("");
  const [limite, setLimite] = useState(40);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lista = useMemo(
    () => proveedoresDeCompras(compras, asignadas, movimientos, materiaPrima),
    [compras, asignadas, movimientos, materiaPrima],
  );
  const pendientes = lista.filter((p) => !p.cuenta && p.sugerida);
  const visibles = lista.filter((p) => {
    if (filtro === "sugeridos" && !(p.sugerida && !p.cuenta)) return false;
    if (filtro === "sin" && p.cuenta) return false;
    const q = buscar.trim().toLowerCase();
    return !q || p.nombre.toLowerCase().includes(q) || p.cuit.includes(q);
  });

  const guardar = async (cambios: Record<string, string | null>) => {
    setGuardando(true);
    setError(null);
    try {
      await onGuardar(cambios);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setGuardando(false);
    }
  };

  if (!lista.length) return null;
  return (
    <section className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Cuenta de cada proveedor</h3>
          <p className="mt-1 max-w-3xl text-sm text-stone-600">
            Las facturas de cada proveedor se registran contra su cuenta:
            honorarios, luz, alquiler, combustible… Los que no tienen cuenta van
            a <strong>Compras de mercaderías</strong>. Los honorarios van contra{" "}
            <strong>Honorarios a pagar</strong> (no Proveedores), y el pago la
            cancela. Así los egresos aparecen en su rubro en las sumas y saldos,
            los mayores y el estado de resultados.
          </p>
        </div>
        {puedeEditar && pendientes.length > 0 && (
          <button
            type="button"
            disabled={guardando}
            onClick={() =>
              guardar(
                Object.fromEntries(pendientes.map((p) => [p.cuit, p.sugerida])),
              )
            }
            className="rounded-md bg-marca px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {pendientes.length === 1
              ? "Usar la sugerencia"
              : `Usar las ${pendientes.length} sugerencias`}
          </button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          value={buscar}
          onChange={(e) => setBuscar(e.target.value)}
          placeholder="Buscar proveedor o CUIT"
          className="min-w-0 flex-1 rounded-md border border-stone-300 px-3 py-1.5 text-sm"
        />
        <select
          aria-label="Filtro de proveedores"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value as typeof filtro)}
          className="rounded-md border border-stone-300 px-2 py-1.5 text-sm"
        >
          <option value="todos">Todos ({lista.length})</option>
          <option value="sugeridos">
            Con sugerencia ({pendientes.length})
          </option>
          <option value="sin">
            Sin cuenta ({lista.filter((p) => !p.cuenta).length})
          </option>
        </select>
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <datalist id="cuentas-proveedor">
        <option value={textoCuenta(YA_EN_BANCO, nombreCuenta)} />
        {OPCIONES.map((c) => (
          <option key={c.codigo} value={etiquetaCuenta(c)} />
        ))}
      </datalist>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-wide text-stone-500">
              <th className="py-2 pr-2">Proveedor</th>
              <th className="pr-2 text-right">Facturas</th>
              <th className="pr-2 text-right">Neto comprado</th>
              <th className="pr-2">Cuenta</th>
            </tr>
          </thead>
          <tbody>
            {visibles.slice(0, limite).map((p) => (
              <tr key={p.cuit} className="border-b border-stone-100 align-top">
                <td className="py-2 pr-2">
                  <div className="font-medium">{p.nombre || "—"}</div>
                  <div className="text-xs text-stone-500">
                    {cuitConGuiones(p.cuit)}
                  </div>
                </td>
                <td className="py-2 pr-2 text-right tabular-nums">
                  {p.facturas}
                </td>
                <td className="py-2 pr-2 text-right tabular-nums">
                  {pesos(p.neto)}
                </td>
                <td className="py-2 pr-2">
                  {puedeEditar ? (
                    <input
                      aria-label={`Cuenta de ${p.nombre}`}
                      list="cuentas-proveedor"
                      key={p.cuenta ?? "ninguna"}
                      defaultValue={
                        p.cuenta ? textoCuenta(p.cuenta, nombreCuenta) : ""
                      }
                      placeholder={`${POR_DEFECTO} Compras de mercaderías`}
                      onChange={(e) => {
                        const texto = e.target.value.trim();
                        const codigo = texto.split(/\s+/)[0];
                        if (!texto) guardar({ [p.cuit]: null });
                        else if (
                          codigo === YA_EN_BANCO ||
                          OPCIONES.some((c) => c.codigo === codigo)
                        )
                          guardar({ [p.cuit]: codigo });
                      }}
                      className="w-full min-w-64 rounded-md border border-stone-300 px-2 py-1 text-sm"
                    />
                  ) : (
                    <span>
                      {p.cuenta
                        ? textoCuenta(p.cuenta, nombreCuenta)
                        : "Compras de mercaderías"}
                    </span>
                  )}
                  {p.automatica && (
                    <div className="mt-1 text-xs text-emerald-800">
                      Automática: se le pagaron honorarios (factura y pago van
                      contra Honorarios a pagar).
                    </div>
                  )}
                  {!p.cuenta && p.sugerida && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-sky-800">
                      Sugerida: {textoCuenta(p.sugerida, nombreCuenta)}
                      {puedeEditar && (
                        <button
                          type="button"
                          onClick={() => guardar({ [p.cuit]: p.sugerida })}
                          className="rounded border border-sky-300 px-1.5 py-0.5 font-medium"
                        >
                          Usar
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {visibles.length > limite && (
        <button
          type="button"
          onClick={() => setLimite((l) => l + 100)}
          className="mt-2 rounded-md border border-stone-300 px-3 py-1.5 text-sm"
        >
          Mostrar más
        </button>
      )}
    </section>
  );
}
