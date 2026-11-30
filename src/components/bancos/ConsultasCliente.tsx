"use client";

import { useState } from "react";
import type { ConsultaBanco } from "@/lib/bancos/consultas";
import { fechaCorta, pesos } from "@/lib/formato";

function Responder({
  consulta,
  onResponder,
}: {
  consulta: ConsultaBanco;
  onResponder: (respuesta: string) => Promise<void>;
}) {
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">{consulta.descripcion}</span>
        <span
          className={`tabular-nums font-semibold ${consulta.importe < 0 ? "text-red-700" : "text-emerald-700"}`}
        >
          $ {pesos(consulta.importe)}
        </span>
      </div>
      <div className="text-xs text-stone-500">
        {fechaCorta(consulta.fecha)} · cuenta {consulta.cuenta} ·{" "}
        {consulta.pregunta}
      </div>
      <form
        className="mt-2 flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!texto.trim()) return;
          setEnviando(true);
          setError(null);
          try {
            await onResponder(texto);
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
            setEnviando(false);
          }
        }}
      >
        <input
          aria-label={`Respuesta sobre ${consulta.descripcion}`}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ej.: pago al proveedor de harina, retiro para gastos personales…"
          className="min-w-0 flex-1 rounded-md border border-stone-300 px-3 py-1.5 text-sm"
        />
        <button
          type="submit"
          disabled={enviando || !texto.trim()}
          className="rounded-md bg-marca px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {enviando ? "Enviando…" : "Responder"}
        </button>
      </form>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </li>
  );
}

/** En el Inicio: las consultas del estudio sobre movimientos del banco. */
export function ConsultasCliente({
  consultas,
  esEstudio,
  onResponder,
  onIrAlBanco,
}: {
  consultas: ConsultaBanco[];
  esEstudio: boolean;
  onResponder: (c: ConsultaBanco, respuesta: string) => Promise<void>;
  onIrAlBanco: () => void;
}) {
  const pendientes = consultas.filter((c) => !c.respuesta);
  const respondidas = consultas.filter((c) => c.respuesta);

  if (esEstudio)
    return (
      <button
        type="button"
        onClick={onIrAlBanco}
        className="mb-5 flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left shadow-sm hover:bg-amber-100/60"
      >
        <span>
          <span className="block font-semibold text-amber-950">
            ❓ Consultas al cliente sobre el banco
          </span>
          <span className="block text-sm text-amber-900">
            {pendientes.length} sin responder · {respondidas.length} respondidas
          </span>
        </span>
        <span className="rounded-md bg-marca px-3 py-1.5 text-sm font-medium text-white">
          Ver en la conciliación →
        </span>
      </button>
    );

  if (!pendientes.length) return null;
  return (
    <section className="mb-5 rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
      <h2 className="font-semibold text-amber-950">
        ❓ El estudio necesita que le digas de qué son estos movimientos del
        banco
      </h2>
      <p className="mt-1 text-sm text-stone-600">
        Escribí en pocas palabras qué fue cada uno (a quién se le pagó o quién
        te pagó y por qué). Con eso lo registramos bien.
      </p>
      <ul className="mt-2 divide-y divide-stone-100">
        {pendientes.map((c) => (
          <Responder
            key={c.id ?? c.clave}
            consulta={c}
            onResponder={(r) => onResponder(c, r)}
          />
        ))}
      </ul>
    </section>
  );
}
