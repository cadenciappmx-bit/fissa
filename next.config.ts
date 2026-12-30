import type { NextConfig } from "next";

// Fissa es una app detrás de sesión: casi todo es dinámico por usuario, así que
// se deja el renderizado clásico (sin Cache Components) para mantener el código simple.
const nextConfig: NextConfig = {
  experimental: {
    // La constancia del paciente (máximo 3 MB) y los XML o el ZIP del SAT de Mis gastos (máximo 9 MB), más el sobre del formulario.
    serverActions: { bodySizeLimit: "10mb" },
  },
  // Solo en desarrollo: abrir la app desde el celular en la misma red Wi-Fi (npm run dev:celular).
  // Direcciones de casa u oficina (192.168.x.x, 10.x.x.x) y nombres como «mi-mac.local».
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "*.local"],
  // Issa lee docs/conocimiento-fissa.md en el servidor: que el archivo viaje con el código al publicar.
  outputFileTracingIncludes: { "/app/**": ["./docs/conocimiento-fissa.md"] },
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
