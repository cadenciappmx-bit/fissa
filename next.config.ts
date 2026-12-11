import type { NextConfig } from "next";

// Fissa es una app detrás de sesión: casi todo es dinámico por usuario, así que
// se deja el renderizado clásico (sin Cache Components) para mantener el código simple.
const nextConfig: NextConfig = {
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
