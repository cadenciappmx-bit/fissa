"use client";

import { useActionState } from "react";
import { Aviso, Boton } from "@/components/ui";
import { descartarBorrador, reintentarTimbrado, type EstadoFacturar } from "../../facturar/acciones";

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
