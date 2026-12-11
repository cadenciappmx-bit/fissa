"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Aviso, Boton, Campo, Selector } from "@/components/ui";
import type { Profesion } from "@/lib/profesiones";
import { registrar, type EstadoFormulario } from "../acciones";

export function FormularioRegistro({ profesiones, profesionInicial }: { profesiones: Profesion[]; profesionInicial?: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoFormulario, FormData>(registrar, {});
  const v = estado.valores ?? {};
  return (
    <form action={accion} className="space-y-4">
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <Selector
        etiqueta="¿A qué te dedicas?"
        name="profesion"
        defaultValue={v.profesion ?? profesionInicial ?? ""}
        error={estado.campos?.profesion}
        required
      >
        <option value="" disabled>
          Elige tu profesión
        </option>
        {profesiones.map((p) => (
          <option key={p.clave} value={p.clave}>
            {p.nombre}
          </option>
        ))}
      </Selector>
      <Campo etiqueta="Tu nombre" name="nombre" autoComplete="name" defaultValue={v.nombre} error={estado.campos?.nombre} required />
      <Campo
        etiqueta="Correo"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={v.email}
        error={estado.campos?.email}
        required
      />
      <Campo
        etiqueta="Contraseña"
        name="contrasena"
        type="password"
        autoComplete="new-password"
        ayuda="Al menos 8 caracteres."
        error={estado.campos?.contrasena}
        minLength={8}
        required
      />
      <Boton type="submit" className="w-full" disabled={pendiente}>
        {pendiente ? "Creando tu cuenta…" : "Crear mi cuenta"}
      </Boton>
      <p className="text-center text-sm text-gris">
        ¿Ya tienes cuenta?{" "}
        <Link href="/entrar" className="font-semibold text-verde">
          Entra
        </Link>
      </p>
    </form>
  );
}
