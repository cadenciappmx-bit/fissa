import type { NextConfig } from "next";

// Fissa es una app detrás de sesión: casi todo es dinámico por usuario, así que
// se deja el renderizado clásico (sin Cache Components) para mantener el código simple.
const nextConfig: NextConfig = {
  experimental: {
    // La constancia del paciente (máximo 3 MB) y los XML o el ZIP del SAT de Mis gastos (máximo 9 MB), más el sobre del formulario.
    serverActions: { bodySizeLimit: "10mb" },
  },
  // Fotos y objetos de la landing: se reducen al tamaño en pantalla con calidad 90 para no perder detalle.
  images: { qualities: [75, 90] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
