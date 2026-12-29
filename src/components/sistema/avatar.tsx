"use client";

import { useState } from "react";
import { iniciales } from "@/lib/iniciales";

/**
 * Avatar del usuario: su foto en círculo o, si no tiene o no carga, hasta dos iniciales en verde sobre menta.
 * Es decorativo (aria-hidden): el nombre siempre va escrito al lado o en el nombre accesible del botón.
 */
export function Avatar({ nombre, foto, className = "size-10 text-sm" }: { nombre: string; foto?: string | null; className?: string }) {
  const [falla, setFalla] = useState(false);
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full border border-[#c1e4d5] bg-menta-fuerte font-semibold text-verde ${className}`}
    >
      {foto && !falla ? (
        // eslint-disable-next-line @next/next/no-img-element -- foto privada servida por /cuenta/foto, sin optimizar
        <img src={foto} alt="" className="size-full object-cover" onError={() => setFalla(true)} />
      ) : (
        iniciales(nombre)
      )}
    </span>
  );
}
