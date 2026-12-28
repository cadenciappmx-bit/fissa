import type { Metadata } from "next";
import { Aviso, Tarjeta } from "@/components/ui";
import { FormularioEntrar } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaEntrar({ searchParams }: PageProps<"/entrar">) {
  const { contrasena } = await searchParams;
  return (
    <Tarjeta className="space-y-6 p-6 sm:p-8">
      <h1 className="text-2xl font-semibold">Entra a tu cuenta</h1>
      {contrasena === "nueva" && <Aviso titulo="Tu contraseña cambió">Ya puedes entrar con la nueva. Cerramos tu sesión en los demás aparatos.</Aviso>}
      <FormularioEntrar />
    </Tarjeta>
  );
}
