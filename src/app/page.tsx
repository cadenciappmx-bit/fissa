import type { Metadata, Viewport } from "next";
import { Landing } from "@/components/landing/landing";
import { SLUG_INICIAL, slugDeParametro } from "@/components/landing/datos";

export const metadata: Metadata = {
  title: { absolute: "Fissa · Facturación para profesionales de la salud" },
  description: "Tu paciente llena sus datos en un enlace. Tú eliges el servicio, revisas el IVA sugerido y envías la factura desde tu celular.",
};

export const viewport: Viewport = { themeColor: "#f6faf7" };

/**
 * Landing pública. Con ?profesion=<clave> (por ejemplo psicologia o nutricion#demo) se personaliza desde el servidor;
 * solo se reconocen las claves previstas y cualquier otro valor muestra la portada general (Nutrición).
 */
export default async function Inicio({ searchParams }: PageProps<"/">) {
  const { profesion } = await searchParams;
  const slug = slugDeParametro(profesion);
  return <Landing inicial={slug ?? SLUG_INICIAL} personalizado={slug !== null} />;
}
