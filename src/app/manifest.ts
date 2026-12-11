import type { MetadataRoute } from "next";

// Para instalar fissa en el celular como una app (en Android: «Instalar app»; en iPhone: Compartir → «Agregar a inicio»).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "fissa · Facturación para la salud",
    short_name: "fissa",
    description: "Factura tu consulta en dos clics, con el IVA correcto de tu profesión.",
    lang: "es-MX",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#F4F7F5",
    theme_color: "#0B6E5B",
    icons: [
      { src: "/iconos/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/iconos/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/iconos/icono-enmascarable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Facturar", url: "/app/facturar" }],
  };
}
