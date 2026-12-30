"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Icono } from "@/components/sistema/iconos";
import { estiloCampo } from "@/components/ui";

/**
 * Búsqueda (paciente, RFC o folio) y mes de Mis facturas. Cambian la dirección (?q=…&mes=…), así que la lista
 * la filtra el servidor y el filtro se conserva al recargar o compartir el enlace. El ZIP baja el mes elegido y el Excel,
 * la lista con los mismos filtros.
 */
export function FiltrosFacturas({ meses, mesActual, puedeDescargar }: { meses: [string, string][]; mesActual: string; puedeDescargar: boolean }) {
  const router = useRouter();
  const ruta = usePathname();
  const parametros = useSearchParams();
  const [cargando, iniciar] = useTransition();
  const [texto, setTexto] = useState(parametros.get("q") ?? "");
  const mes = parametros.get("mes") ?? "";
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined);

  const ir = (cambios: Record<string, string>) => {
    const p = new URLSearchParams(parametros);
    for (const [k, v] of Object.entries(cambios)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const q = p.toString();
    iniciar(() => router.replace(q ? `${ruta}?${q}` : ruta, { scroll: false }));
  };
  useEffect(() => () => clearTimeout(reloj.current), []);

  const zip = mes || mesActual;
  // El Excel baja exactamente lo que se ve: misma pestaña, búsqueda y mes.
  const excel = new URLSearchParams([...parametros].filter(([k]) => ["ver", "q", "mes"].includes(k))).toString();
  return (
    <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
      <form
        role="search"
        className="relative md:max-w-md md:flex-1"
        onSubmit={(e) => {
          e.preventDefault();
          clearTimeout(reloj.current);
          ir({ q: texto.trim() });
        }}
      >
        <Icono nombre="Search" className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-gris" />
        <input
          type="search"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            clearTimeout(reloj.current);
            const v = e.target.value.trim();
            reloj.current = setTimeout(() => ir({ q: v }), 350);
          }}
          placeholder="Buscar por paciente, RFC o folio"
          aria-label="Buscar facturas"
          className={`${estiloCampo} !pl-10`}
        />
        {cargando && <span className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-giro rounded-full border-2 border-verde-claro border-t-verde" aria-hidden />}
      </form>
      <div className={`grid gap-2.5 md:ml-auto md:flex ${puedeDescargar ? "grid-cols-[1fr_auto_auto]" : "grid-cols-1"}`}>
        <label className="relative">
          <span className="sr-only">Mes</span>
          <Icono nombre="CalendarDays" className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-tinta" />
          <select value={mes} onChange={(e) => ir({ mes: e.target.value })} className={`${estiloCampo} !pl-10 font-semibold md:!w-56`}>
            <option value="">Todos los meses</option>
            {meses.map(([clave, nombre]) => (
              <option key={clave} value={clave}>
                {nombre}
              </option>
            ))}
          </select>
        </label>
        {puedeDescargar && (
          <a
            href={`/app/facturas/descargar?mes=${zip}`}
            title={`XML y PDF de ${meses.find(([c]) => c === zip)?.[1] ?? zip} en un ZIP`}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-linea bg-white px-4 text-sm font-semibold whitespace-nowrap shadow-tarjeta hover:border-verde/50 hover:text-verde"
          >
            <Icono nombre="Download" className="size-[18px]" />
            <span>
              <span className="max-sm:sr-only">Descargar </span>ZIP
            </span>
          </a>
        )}
        {puedeDescargar && (
          <a
            href={`/app/facturas/excel${excel ? `?${excel}` : ""}`}
            title="La lista de facturas que estás viendo, con montos e impuestos, en Excel"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-linea bg-white px-4 text-sm font-semibold whitespace-nowrap shadow-tarjeta hover:border-verde/50 hover:text-verde"
          >
            <Icono nombre="FileSpreadsheet" className="size-[18px]" />
            <span>
              <span className="sr-only">Descargar en </span>Excel
            </span>
          </a>
        )}
      </div>
    </div>
  );
}
