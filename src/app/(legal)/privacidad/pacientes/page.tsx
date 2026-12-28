import type { Metadata } from "next";
import { PaginaLegal } from "@/components/legal";
import { PRIVACIDAD_PACIENTES } from "@/lib/legal";

export const metadata: Metadata = { title: "Aviso de privacidad para pacientes" };

export default function Pagina() {
  return <PaginaLegal doc={PRIVACIDAD_PACIENTES} />;
}
