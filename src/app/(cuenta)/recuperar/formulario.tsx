"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Aviso, Boton, Campo } from "@/components/ui";
import { pedirRecuperacion, type EstadoRecuperar } from "../acciones";

export function FormularioRecuperar() {
  const [estado, accion, pendiente] = useActionState<EstadoRecuperar, FormData>(pedirRecuperacion, {});
  if (estado.enviado) {
    return (
      <div className="space-y-4">
        <Aviso titulo="Revisa tu correo">
          Si hay una cuenta con <strong>{estado.valores?.email}</strong>, te llegará un link en unos minutos. Vence en una hora y sirve una
          sola vez. Si no lo ves, busca en la carpeta de spam.
        </Aviso>
        <p className="text-center text-sm">
          <Link href="/entrar" className="font-semibold text-verde">
            Volver a entrar
          </Link>
        </p>
      </div>
    );
  }
  return (
    <form action={accion} className="space-y-4">
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <Campo etiqueta="Correo" name="email" type="email" autoComplete="email" defaultValue={estado.valores?.email} error={estado.campos?.email} required />
      <Boton type="submit" className="w-full" disabled={pendiente}>
        {pendiente ? "Mandando…" : "Mandarme el link"}
      </Boton>
      <p className="text-center text-sm text-gris">
        ¿Ya te acordaste?{" "}
        <Link href="/entrar" className="font-semibold text-verde">
          Entra
        </Link>
      </p>
    </form>
  );
}
