import type { Metadata } from "next";
import Link from "next/link";
import { Tarjeta } from "@/components/ui";
import { buscarRecuperacion } from "@/lib/acceso";
import { db } from "@/lib/db";
import { FormularioNueva } from "./formulario";

// El token va en la dirección: que no se indexe ni viaje como «referer».
export const metadata: Metadata = { title: "Escribe tu nueva contraseña", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function NuevaContrasena({ params }: PageProps<"/recuperar/[token]">) {
  const { token } = await params;
  const { estado, recuperacion } = await buscarRecuperacion(db, token);
  if (!recuperacion) {
    const textos = {
      vencida: ["Este link ya venció", "Los links para cambiar la contraseña duran una hora. Pide otro."],
      usada: ["Este link ya se usó", "Cada link sirve una vez. Si no cambiaste tu contraseña, pide otro."],
      "no-existe": ["Este link no sirve", "Revisa que hayas abierto el link completo del correo, o pide otro."],
    } as const;
    const [titulo, texto] = textos[estado === "vigente" ? "no-existe" : estado];
    return (
      <Tarjeta className="space-y-3 p-6 text-center sm:p-8">
        <h1 className="text-xl font-semibold">{titulo}</h1>
        <p className="text-gris">{texto}</p>
        <Link href="/recuperar" className="inline-block font-semibold text-verde">
          Pedir otro link
        </Link>
      </Tarjeta>
    );
  }
  return (
    <Tarjeta className="p-6 sm:p-8">
      <h1 className="text-2xl font-semibold">Escribe tu nueva contraseña</h1>
      <p className="mb-6 mt-1 text-gris">Para {recuperacion.usuario.email}. Al guardarla, se cierra tu sesión en los demás aparatos.</p>
      <FormularioNueva token={token} email={recuperacion.usuario.email} />
    </Tarjeta>
  );
}
