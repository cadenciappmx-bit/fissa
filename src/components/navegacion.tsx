"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type ItemNav = { href: string; texto: string; listo: boolean };

export function Navegacion({ items }: { items: ItemNav[] }) {
  const ruta = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col" aria-label="Secciones">
      {items.map((i) => {
        const activo = i.href === "/app" || i.href === "/admin" ? ruta === i.href : ruta.startsWith(i.href);
        if (!i.listo) {
          return (
            <span
              key={i.href}
              className="hidden shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm text-gris/70 md:flex"
              title="Se construye en un bloque siguiente"
            >
              {i.texto}
              <span className="rounded-full bg-hueso px-2 text-[10px] font-semibold uppercase">Pronto</span>
            </span>
          );
        }
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={activo ? "page" : undefined}
            className={`shrink-0 rounded-xl px-3 py-2 text-sm font-medium ${
              activo ? "bg-menta text-verde" : "text-tinta hover:bg-hueso"
            }`}
          >
            {i.texto}
          </Link>
        );
      })}
    </nav>
  );
}
