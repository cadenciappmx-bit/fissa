"use client";

import { useActionState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { Aviso, Boton, Campo } from "@/components/ui";
import { descartarBorrador, reintentarTimbrado, type EstadoFacturar } from "../../facturar/acciones";
import { mandarPorCorreo, renovarDescarga, type EstadoEntrega } from "./acciones";

export function BotonTimbrar({ id }: { id: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoFacturar, FormData>(reintentarTimbrado, {});
  return (
    <form action={accion} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Timbrando…" : "Timbrar ahora"}
      </Boton>
    </form>
  );
}

export function BotonDescartar({ id }: { id: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoFacturar, FormData>(descartarBorrador, {});
  return (
    <form
      action={accion}
      onSubmit={(e) => {
        if (!confirm("¿Descartar esta factura sin timbrar?")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <Boton type="submit" variante="fantasma" className="text-error hover:bg-error-claro" disabled={pendiente}>
        Descartar
      </Boton>
    </form>
  );
}

export function FormularioCorreo({ id, correo }: { id: string; correo: string | null }) {
  const [estado, accion, pendiente] = useActionState<EstadoEntrega, FormData>(mandarPorCorreo, {});
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Campo etiqueta="Correo del paciente" name="correo" type="email" defaultValue={correo ?? ""} required className="flex-1" autoComplete="off" />
        <Boton type="submit" variante="secundario" disabled={pendiente}>
          {pendiente ? "Mandando…" : "Mandar por correo"}
        </Boton>
      </div>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      {estado.ok && <p className="text-sm text-verde">{estado.ok}</p>}
    </form>
  );
}

export function BotonRenovarDescarga({ id }: { id: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoEntrega, FormData>(renovarDescarga, {});
  return (
    <form
      action={accion}
      onSubmit={(e) => {
        if (!confirm("¿Crear un link nuevo? El que ya mandaste dejará de funcionar.")) e.preventDefault();
      }}
      className="inline"
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pendiente} className="text-sm text-verde hover:underline disabled:opacity-60">
        {pendiente ? "Creando…" : "Crear link nuevo"}
      </button>
      {estado.ok && <span className="ml-2 text-sm text-gris">{estado.ok}</span>}
    </form>
  );
}
