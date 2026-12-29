"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { estiloCampo } from "@/components/ui";

/** Elige cuántos meses ve la gráfica (?periodo=3|6|12) sin perder el lugar de la página. */
export function SelectorPeriodo({ valor, opciones }: { valor: number; opciones: { valor: number; texto: string }[] }) {
  const router = useRouter();
  const ruta = usePathname();
  const parametros = useSearchParams();
  const [cargando, iniciar] = useTransition();
  return (
    <select
      aria-label="Periodo de la gráfica"
      value={valor}
      disabled={cargando}
      onChange={(e) => {
        const p = new URLSearchParams(parametros);
        p.set("periodo", e.target.value);
        iniciar(() => router.replace(`${ruta}?${p}`, { scroll: false }));
      }}
      className={`${estiloCampo} !min-h-10 !w-auto !py-1.5 !pr-8 !text-sm`}
    >
      {opciones.map((o) => (
        <option key={o.valor} value={o.valor}>
          {o.texto}
        </option>
      ))}
    </select>
  );
}
