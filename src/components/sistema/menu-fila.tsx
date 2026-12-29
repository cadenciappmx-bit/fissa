"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icono, type NombreIcono } from "./iconos";

export type AccionFila = { texto: string; href: string; icono: NombreIcono; descarga?: boolean };

/**
 * Menú «…» de un renglón (ver, descargar PDF o XML…). Se abre con clic o teclado, se cierra con Escape o al
 * hacer clic afuera y devuelve el foco al botón. Solo lleva acciones reales del renglón.
 */
export function MenuFila({ etiqueta, acciones }: { etiqueta: string; acciones: AccionFila[] }) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAbierto(false);
        boton.current?.focus();
      }
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    caja.current?.querySelector<HTMLElement>("a")?.focus();
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);
  return (
    <div ref={caja} className="relative">
      <button
        ref={boton}
        type="button"
        aria-label={etiqueta}
        aria-haspopup="menu"
        aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)}
        className="grid size-10 place-items-center rounded-xl text-gris hover:bg-hueso hover:text-tinta aria-expanded:bg-hueso"
      >
        <Icono nombre="Ellipsis" className="size-5" />
      </button>
      {abierto && (
        <div role="menu" className="absolute top-full right-0 z-30 mt-1 w-52 animate-superficie rounded-2xl border border-linea bg-white p-1.5 shadow-flotante">
          {acciones.map((a) =>
            a.descarga ? (
              <a key={a.href} role="menuitem" href={a.href} onClick={() => setAbierto(false)} className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium hover:bg-[#eff6f2] hover:text-verde">
                <Icono nombre={a.icono} className="size-[18px] text-verde" />
                {a.texto}
              </a>
            ) : (
              <Link key={a.href} role="menuitem" href={a.href} onClick={() => setAbierto(false)} className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium hover:bg-[#eff6f2] hover:text-verde">
                <Icono nombre={a.icono} className="size-[18px] text-verde" />
                {a.texto}
              </Link>
            ),
          )}
        </div>
      )}
    </div>
  );
}
