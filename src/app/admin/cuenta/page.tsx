import type { Metadata } from "next";
import { EncabezadoPagina, Tarjeta } from "@/components/ui";
import { requerirUsuario } from "@/lib/auth";
import { FormularioContrasena } from "@/app/app/configuracion/formularios";

export const metadata: Metadata = { title: "Tu cuenta" };

export default async function CuentaAdmin() {
  const usuario = await requerirUsuario("administracion");
  return (
    <div className="space-y-6">
      <EncabezadoPagina titulo="Tu cuenta" descripcion={`Entras como ${usuario.email}.`} />
      <Tarjeta className="max-w-2xl space-y-4">
        <div>
          <h2 className="titulo-seccion">Cambiar contraseña</h2>
          <p className="text-sm text-gris">Al cambiarla cerramos tu sesión en otros aparatos. Usa una que no uses en otro lado.</p>
        </div>
        <FormularioContrasena />
      </Tarjeta>
    </div>
  );
}
