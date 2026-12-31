"use client";

import { useActionState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { Aviso, Boton, Campo } from "@/components/ui";
import { probarCorreo, type EstadoPruebaCorreo } from "./acciones";

export function FormularioProbarCorreo({ correo }: { correo: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoPruebaCorreo, FormData>(probarCorreo, {});
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-3">
      <Campo etiqueta="Mándalo a" name="para" type="email" defaultValue={correo} autoComplete="off" required />
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      {estado.ok && (
        <p className="text-sm text-verde" role="status">
          {estado.ok}
        </p>
      )}
      <Boton type="submit" variante="secundario" disabled={pendiente}>
        {pendiente ? "Mandando…" : "Mandar correo de prueba"}
      </Boton>
    </form>
  );
}
