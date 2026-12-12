"use client";

import { useActionState, useState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { Aviso, Boton } from "@/components/ui";
import { PERIODICIDADES } from "@/lib/fiscal/periodos";
import { cambiarPeriodicidad, timbrarGlobalesAhora, type EstadoGlobal } from "./acciones";

export function FormularioPeriodicidad({ actual }: { actual: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoGlobal, FormData>(cambiarPeriodicidad, {});
  const [valor, setValor] = useState(actual);
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-3">
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium">¿Cada cuánto se hace?</legend>
        {PERIODICIDADES.map((p) => (
          <label
            key={p.valor}
            className={`flex cursor-pointer gap-3 rounded-xl border px-4 py-3 ${valor === p.valor ? "border-verde bg-menta/40" : "border-linea"}`}
          >
            <input
              type="radio"
              name="periodicidad"
              value={p.valor}
              checked={valor === p.valor}
              onChange={() => setValor(p.valor)}
              className="mt-1 size-4 accent-verde"
            />
            <span>
              <span className="block font-medium">{p.nombre}</span>
              <span className="block text-sm text-gris">{p.detalle}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Boton type="submit" variante="secundario" disabled={pendiente || valor === actual}>
        {pendiente ? "Guardando…" : "Guardar"}
      </Boton>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      {estado.ok && <p className="text-sm text-verde">{estado.ok}</p>}
    </form>
  );
}

export function BotonTimbrarGlobales({ id, texto = "Timbrar ahora" }: { id?: string; texto?: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoGlobal, FormData>(timbrarGlobalesAhora, {});
  return (
    <form action={accion} className="space-y-2">
      {id && <input type="hidden" name="id" value={id} />}
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Timbrando…" : texto}
      </Boton>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      {estado.ok && <p className="text-sm text-verde">{estado.ok}</p>}
    </form>
  );
}
