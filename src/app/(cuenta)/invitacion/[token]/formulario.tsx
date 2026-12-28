"use client";

import { useActionState } from "react";
import { Aviso, Boton, Campo } from "@/components/ui";
import { aceptar, type EstadoAceptar } from "./acciones";

export function FormularioAceptar({ token, nombre, email }: { token: string; nombre: string; email: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoAceptar, FormData>(aceptar, {});
  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <Campo etiqueta="Correo" value={email} readOnly disabled />
      <Campo etiqueta="Tu nombre" name="nombre" defaultValue={nombre} autoComplete="name" required />
      <Campo etiqueta="Crea tu contraseña" name="contrasena" type="password" autoComplete="new-password" ayuda="Al menos 8 caracteres." required />
      <Campo etiqueta="Repítela" name="confirmar" type="password" autoComplete="new-password" required />
      <Boton type="submit" className="w-full" disabled={pendiente}>
        {pendiente ? "Entrando…" : "Crear mi usuario y entrar"}
      </Boton>
    </form>
  );
}
