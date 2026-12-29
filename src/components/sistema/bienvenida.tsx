"use client";

import { useEffect, useState } from "react";
import { Simbolo } from "@/components/marca";

/**
 * Bienvenida de fissa justo después de iniciar sesión: el recibo y la palabra fissa se revelan sobre hueso con un
 * halo menta y el panel aparece detrás (800 ms, sin bloquear clics). Sale una vez por acceso: la cookie que la
 * pide se borra al mostrarse, así que no se repite al recargar ni al cambiar de sección. Con movimiento reducido
 * no se muestra.
 */
export function Bienvenida() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    document.cookie = "fissa_bienvenida=; path=/; max-age=0; samesite=lax";
    // Con movimiento reducido el CSS ya la oculta; se desmonta enseguida.
    const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => setVisible(false), reducido ? 0 : 850);
    return () => clearTimeout(t);
  }, []);
  if (!visible) return null;
  return (
    <div className="fissa-bienvenida" aria-hidden="true" data-testid="bienvenida">
      <div className="revelado inline-flex items-center gap-3 font-marca text-[clamp(44px,12vw,64px)] font-bold tracking-[-0.06em]">
        <Simbolo className="h-[1.05em] w-[1.05em]" />
        <span>
          <span className="text-tinta">fi</span>
          <span className="text-verde">ss</span>
          <span className="text-tinta">a</span>
        </span>
      </div>
    </div>
  );
}
