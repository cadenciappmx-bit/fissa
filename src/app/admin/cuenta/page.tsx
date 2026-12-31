import type { Metadata } from "next";
import { EncabezadoPagina, Tarjeta } from "@/components/ui";
import { requerirUsuario } from "@/lib/auth";
import { FormularioContrasena } from "@/app/app/configuracion/formularios";
import { correoDePrueba } from "@/lib/correo";
import { FormularioProbarCorreo } from "./formulario";

export const metadata: Metadata = { title: "Tu cuenta" };

export default async function CuentaAdmin() {
  const usuario = await requerirUsuario("administracion");
  return (
    <div className="space-y-6">
      <EncabezadoPagina titulo="Tu cuenta" descripcion={`Entras como ${usuario.email}. Tu contraseña y la prueba del correo.`} />
      <Tarjeta className="max-w-2xl space-y-4">
        <div>
          <h2 className="titulo-seccion">Cambiar contraseña</h2>
          <p className="text-sm text-gris">Al cambiarla cerramos tu sesión en otros aparatos. Usa una que no uses en otro lado.</p>
        </div>
        <FormularioContrasena />
      </Tarjeta>
      <Tarjeta className="max-w-2xl space-y-4">
        <div>
          <h2 className="titulo-seccion">Probar el correo</h2>
          <p className="text-sm text-gris">
            {correoDePrueba()
              ? "El correo real todavía no está configurado: los correos se quedan en la bandeja local de prueba. Pon las variables SMTP_* en Vercel y vuelve a publicar."
              : `Los correos salen por ${process.env.SMTP_HOST}${process.env.SMTP_PORT ? `:${process.env.SMTP_PORT}` : ""} como ${process.env.CORREO_REMITENTE || "fissa"}.`}
          </p>
        </div>
        <FormularioProbarCorreo correo={usuario.email} />
      </Tarjeta>
    </div>
  );
}
