import type { Metadata } from "next";
import Link from "next/link";
import { Tarjeta } from "@/components/ui";
import { db } from "@/lib/db";
import { NOMBRE_ROL } from "@/lib/permisos";
import { buscarInvitacion } from "@/lib/usuarios";
import { FormularioAceptar } from "./formulario";

// El token va en la dirección: que no se indexe ni viaje como «referer».
export const metadata: Metadata = { title: "Tu invitación", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Invitacion({ params }: PageProps<"/invitacion/[token]">) {
  const { token } = await params;
  const { estado, invitacion } = await buscarInvitacion(db, token);

  if (estado !== "vigente" || !invitacion) {
    const textos = {
      vencida: ["Esta invitación ya venció", `Pídele a ${invitacion?.profesional.nombre ?? "quien te invitó"} que te mande otra.`],
      usada: ["Esta invitación ya se usó", "Si ya creaste tu usuario, entra con tu correo y tu contraseña."],
      cancelada: ["Esta invitación se canceló", "Pídele a quien te invitó que te mande otra si la necesitas."],
      "no-existe": ["Esta invitación no existe", "Revisa que hayas copiado el link completo."],
    } as const;
    const [titulo, texto] = textos[estado === "vigente" ? "no-existe" : estado];
    return (
      <Tarjeta className="space-y-3 p-6 text-center sm:p-8">
        <h1 className="text-xl font-semibold">{titulo}</h1>
        <p className="text-gris">{texto}</p>
        <Link href="/entrar" className="inline-block font-semibold text-verde">
          Ir a entrar
        </Link>
      </Tarjeta>
    );
  }

  return (
    <Tarjeta className="p-6 sm:p-8">
      <h1 className="text-2xl font-semibold">Hola, {invitacion.nombre}</h1>
      <p className="mb-6 mt-1 text-gris">
        {invitacion.profesional.nombre} te invitó a su cuenta de fissa como {NOMBRE_ROL[invitacion.rol].toLowerCase()}. Crea tu contraseña para entrar.
      </p>
      <FormularioAceptar token={token} nombre={invitacion.nombre} email={invitacion.email} />
    </Tarjeta>
  );
}
