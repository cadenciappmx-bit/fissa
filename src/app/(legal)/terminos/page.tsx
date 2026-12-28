import type { Metadata } from "next";
import { PaginaLegal } from "@/components/legal";
import { TERMINOS } from "@/lib/legal";

export const metadata: Metadata = { title: "Términos de uso" };

export default function Pagina() {
  return <PaginaLegal doc={TERMINOS} />;
}
