import type { ReactNode } from "react";
import { Logotipo } from "@/components/marca";
import { Icono } from "./iconos";

/**
 * Páginas que abre el paciente con un link (datos fiscales, descarga de factura, deducibles): sin cuenta ni menú.
 * Arriba la marca y la nota de que el link es privado; el contenido en una columna cómoda para el celular.
 */
export function MarcoPublico({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col">
      <header className="border-b border-linea bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-2xl items-center justify-between gap-3 px-4">
          <Logotipo className="text-[24px]" />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-menta px-3 py-1 text-xs font-semibold text-verde">
            <Icono nombre="Shield" className="size-3.5" />
            Link privado
          </span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-lg flex-1 space-y-5 px-4 py-8 sm:py-10">{children}</main>
    </div>
  );
}
