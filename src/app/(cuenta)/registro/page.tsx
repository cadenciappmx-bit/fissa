import type { Metadata } from "next";
import { Tarjeta } from "@/components/ui";
import { PROFESIONES } from "@/lib/profesiones";
import { FormularioRegistro } from "./formulario";

export const metadata: Metadata = { title: "Crea tu cuenta" };

export default async function PaginaRegistro({ searchParams }: PageProps<"/registro">) {
  const { profesion } = await searchParams;
  return (
    <Tarjeta className="p-6 sm:p-8">
      <h1 className="text-2xl font-semibold">Crea tu cuenta</h1>
      <p className="mt-1 mb-6 text-gris">Tu catálogo llega precargado con el IVA correcto de tu profesión.</p>
      <FormularioRegistro profesiones={PROFESIONES} profesionInicial={typeof profesion === "string" ? profesion : undefined} />
    </Tarjeta>
  );
}
