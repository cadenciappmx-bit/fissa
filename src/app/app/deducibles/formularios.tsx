"use client";

import { useActionState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { Aviso, Boton, Campo } from "@/components/ui";
import { mandarATodos, mandarDeducibles, renovarEnlaceDeducibles, type EstadoDeducibles } from "./acciones";

export function FormularioCorreoDeducibles({ pacienteId, anio, correo }: { pacienteId: string; anio: number; correo: string | null }) {
  const [estado, accion, pendiente] = useActionState<EstadoDeducibles, FormData>(mandarDeducibles, {});
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-2">
      <input type="hidden" name="pacienteId" value={pacienteId} />
      <input type="hidden" name="anio" value={anio} />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Campo etiqueta="Correo del paciente" name="correo" type="email" defaultValue={correo ?? ""} required className="flex-1" autoComplete="off" />
        <Boton type="submit" disabled={pendiente}>
          {pendiente ? "Mandando…" : "Mandar por correo"}
        </Boton>
      </div>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      {estado.ok && <p className="text-sm text-verde">{estado.ok}</p>}
    </form>
  );
}

export function BotonMandarATodos({ anio, cuantos }: { anio: number; cuantos: number }) {
  const [estado, accion, pendiente] = useActionState<EstadoDeducibles, FormData>(mandarATodos, {});
  return (
    <form
      action={accion}
      onSubmit={(e) => {
        if (!confirm(`¿Mandar su lista de ${anio} por correo a ${cuantos} ${cuantos === 1 ? "paciente" : "pacientes"}?`)) e.preventDefault();
      }}
      className="space-y-2"
    >
      <input type="hidden" name="anio" value={anio} />
      <Boton type="submit" disabled={pendiente || cuantos === 0}>
        {pendiente ? "Mandando…" : `Mandar por correo a ${cuantos} ${cuantos === 1 ? "paciente" : "pacientes"}`}
      </Boton>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      {estado.ok && <p className="text-sm text-verde">{estado.ok}</p>}
    </form>
  );
}

export function BotonRenovarEnlace({ pacienteId, anio }: { pacienteId: string; anio: number }) {
  const [estado, accion, pendiente] = useActionState<EstadoDeducibles, FormData>(renovarEnlaceDeducibles, {});
  return (
    <form
      action={accion}
      onSubmit={(e) => {
        if (!confirm("¿Crear un link nuevo? El que ya mandaste dejará de funcionar.")) e.preventDefault();
      }}
      className="inline"
    >
      <input type="hidden" name="pacienteId" value={pacienteId} />
      <input type="hidden" name="anio" value={anio} />
      <button type="submit" disabled={pendiente} className="text-sm text-verde hover:underline disabled:opacity-60">
        {pendiente ? "Creando…" : "Crear link nuevo"}
      </button>
      {estado.ok && <span className="ml-2 text-sm text-verde">{estado.ok}</span>}
      {estado.error && <span className="ml-2 text-sm text-error">{estado.error}</span>}
    </form>
  );
}
