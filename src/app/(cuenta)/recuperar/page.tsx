import type { Metadata } from "next";
import { Tarjeta } from "@/components/ui";
import { FormularioRecuperar } from "./formulario";

export const metadata: Metadata = { title: "Recupera tu contraseña" };

export default function PaginaRecuperar() {
  return (
    <Tarjeta className="p-6 sm:p-8">
      <h1 className="text-2xl font-semibold">Recupera tu contraseña</h1>
      <p className="mb-6 mt-1 text-gris">Escribe el correo con el que entras y te mandamos un link para escribir una nueva.</p>
      <FormularioRecuperar />
    </Tarjeta>
  );
}
