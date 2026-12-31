"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Aviso, Boton, Campo } from "@/components/ui";
import { aceptar, type EstadoAceptar } from "./acciones";
import { enviarSinReiniciar } from "@/components/enviar";

export function FormularioAceptar({ token, nombre, email }: { token: string; nombre: string; email: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoAceptar, FormData>(aceptar, {});
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <Campo etiqueta="Correo" value={email} readOnly disabled />
      <Campo etiqueta="Tu nombre" name="nombre" defaultValue={nombre} autoComplete="name" required />
      <Campo etiqueta="Crea tu contraseña" name="contrasena" type="password" autoComplete="new-password" ayuda="Al menos 8 caracteres." required />
      <Campo etiqueta="Repítela" name="confirmar" type="password" autoComplete="new-password" required />
      <p className="text-sm text-gris">
        Al crear tu usuario aceptas los{" "}
        <Link href="/terminos" target="_blank" className="font-semibold text-verde underline">
          términos de uso
        </Link>{" "}
        y el{" "}
        <Link href="/privacidad" target="_blank" className="font-semibold text-verde underline">
          aviso de privacidad
        </Link>
        .
      </p>
      <Boton type="submit" className="w-full" disabled={pendiente}>
        {pendiente ? "Entrando…" : "Crear mi usuario y entrar"}
      </Boton>
    </form>
  );
}
