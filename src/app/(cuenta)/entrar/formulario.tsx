"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Aviso, Boton, Campo } from "@/components/ui";
import { entrar, type EstadoFormulario } from "../acciones";

export function FormularioEntrar() {
  const [estado, accion, pendiente] = useActionState<EstadoFormulario, FormData>(entrar, {});
  return (
    <form action={accion} className="space-y-4">
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <Campo
        etiqueta="Correo"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={estado.valores?.email}
        error={estado.campos?.email}
        required
      />
      <Campo
        etiqueta="Contraseña"
        name="contrasena"
        type="password"
        autoComplete="current-password"
        error={estado.campos?.contrasena}
        required
      />
      <Boton type="submit" className="w-full" disabled={pendiente}>
        {pendiente ? "Entrando…" : "Entrar"}
      </Boton>
      <p className="text-center text-sm text-gris">
        ¿Aún no tienes cuenta?{" "}
        <Link href="/registro" className="font-semibold text-verde">
          Crea una
        </Link>
      </p>
    </form>
  );
}
