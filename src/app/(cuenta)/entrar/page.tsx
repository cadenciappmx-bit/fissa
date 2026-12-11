import type { Metadata } from "next";
import { Tarjeta } from "@/components/ui";
import { FormularioEntrar } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

export default function PaginaEntrar() {
  return (
    <Tarjeta className="p-6 sm:p-8">
      <h1 className="mb-6 text-2xl font-semibold">Entra a tu cuenta</h1>
      <FormularioEntrar />
    </Tarjeta>
  );
}
