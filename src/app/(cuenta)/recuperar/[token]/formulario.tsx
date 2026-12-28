"use client";

import { useActionState } from "react";
import { Aviso, Boton, Campo } from "@/components/ui";
import { cambiarConRecuperacion, type EstadoFormulario } from "../../acciones";

export function FormularioNueva({ token, email }: { token: string; email: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoFormulario, FormData>(cambiarConRecuperacion, {});
  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {/* Para que el administrador de contraseñas del navegador la guarde con el correo correcto */}
      <input type="hidden" name="usuario" autoComplete="username" value={email} readOnly />
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <Campo
        etiqueta="Nueva contraseña"
        name="contrasena"
        type="password"
        autoComplete="new-password"
        ayuda="Al menos 8 caracteres."
        error={estado.campos?.contrasena}
        minLength={8}
        required
      />
      <Campo etiqueta="Repítela" name="confirmar" type="password" autoComplete="new-password" error={estado.campos?.confirmar} required />
      <Boton type="submit" className="w-full" disabled={pendiente}>
        {pendiente ? "Guardando…" : "Guardar contraseña"}
      </Boton>
    </form>
  );
}
