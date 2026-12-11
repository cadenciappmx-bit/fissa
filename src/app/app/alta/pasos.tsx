"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PASOS } from "./lista-pasos";


export function Pasos({ pasoAlta }: { pasoAlta: number }) {
  const ruta = usePathname();
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Pasos del alta">
      {PASOS.map((p) => {
        const actual = ruta.startsWith(p.href);
        const hecho = pasoAlta > p.n;
        const disponible = p.n <= pasoAlta;
        const contenido = (
          <>
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                actual ? "bg-verde text-white" : hecho ? "bg-menta text-verde" : "bg-hueso text-gris"
              }`}
            >
              {hecho && !actual ? "✓" : p.n}
            </span>
            <span className={`hidden text-sm sm:inline ${actual ? "font-semibold" : "text-gris"}`}>{p.titulo}</span>
          </>
        );
        return (
          <li key={p.n} className={`flex items-center gap-2 border-t-4 pt-2 ${actual || hecho ? "border-verde" : "border-linea"}`}>
            {disponible && !actual ? (
              <Link href={p.href} className="flex items-center gap-2">
                {contenido}
              </Link>
            ) : (
              <span className="flex items-center gap-2" aria-current={actual ? "step" : undefined}>
                {contenido}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
