import type { Metadata } from "next";
import { PaginaLegal } from "@/components/legal";
import { PRIVACIDAD } from "@/lib/legal";

export const metadata: Metadata = { title: "Aviso de privacidad" };

export default function Pagina() {
  return <PaginaLegal doc={PRIVACIDAD} />;
}
