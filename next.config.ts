import type { NextConfig } from "next";

// Fissa es una app detrás de sesión: casi todo es dinámico por usuario, así que
// se deja el renderizado clásico (sin Cache Components) para mantener el código simple.
const nextConfig: NextConfig = {
  experimental: {
    // La constancia de situación fiscal que sube el paciente (máximo 3 MB, más el sobre del formulario).
    serverActions: { bodySizeLimit: "4mb" },
  },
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
