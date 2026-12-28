// Iconos Lucide del diseño (licencia ISC en assets/licencias), con las mismas medidas del original.
import type { ReactNode } from "react";

function Icono({ children }: { children: ReactNode }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const ChevronAbajo = () => <Icono><path d="m6 9 6 6 6-6" /></Icono>;
export const FlechaDiagonal = () => <Icono><path d="M7 7h10v10" /><path d="M7 17 17 7" /></Icono>;
export const Menu = () => <Icono><path d="M4 5h16" /><path d="M4 12h16" /><path d="M4 19h16" /></Icono>;
export const Reproducir = () => (
  <Icono>
    <path d="M9 9.003a1 1 0 0 1 1.517-.859l4.997 2.997a1 1 0 0 1 0 1.718l-4.997 2.997A1 1 0 0 1 9 14.996z" />
    <circle cx="12" cy="12" r="10" />
  </Icono>
);
export const FlechaAbajo = () => <Icono><path d="M12 5v14" /><path d="m19 12-7 7-7-7" /></Icono>;
export const FlechaDerecha = () => <Icono><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></Icono>;
export const FlechaArriba = () => <Icono><path d="m5 12 7-7 7 7" /><path d="M12 19V5" /></Icono>;
export const CirculoPalomita = () => <Icono><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></Icono>;
export const Circulo = () => <Icono><circle cx="12" cy="12" r="10" /></Icono>;
export const Palomita = () => <Icono><path d="M20 6 9 17l-5-5" /></Icono>;
export const Menos = () => <Icono><path d="M5 12h14" /></Icono>;
export const Mas = () => <Icono><path d="M5 12h14" /><path d="M12 5v14" /></Icono>;
export const Repetir = () => <Icono><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></Icono>;
export const Externo = () => (
  <Icono>
    <path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  </Icono>
);
export const Cerrar = () => <Icono><path d="M18 6 6 18" /><path d="m6 6 12 12" /></Icono>;
