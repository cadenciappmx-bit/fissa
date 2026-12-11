import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

const estilosBoton = {
  primario: "bg-verde text-white hover:bg-verde-oscuro",
  secundario: "bg-white text-tinta border border-linea hover:border-verde hover:text-verde",
  fantasma: "text-verde hover:bg-menta",
} as const;

type Variante = keyof typeof estilosBoton;

const base =
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed";

export function Boton({ variante = "primario", className = "", ...props }: ComponentProps<"button"> & { variante?: Variante }) {
  return <button className={`${base} ${estilosBoton[variante]} ${className}`} {...props} />;
}

export function BotonLink({ variante = "primario", className = "", ...props }: ComponentProps<typeof Link> & { variante?: Variante }) {
  return <Link className={`${base} ${estilosBoton[variante]} ${className}`} {...props} />;
}

/** Botón que es un enlace normal (para descargar archivos o abrir otro sitio, no para navegar en la app). */
export function BotonA({ variante = "primario", className = "", ...props }: ComponentProps<"a"> & { variante?: Variante }) {
  return <a className={`${base} ${estilosBoton[variante]} ${className}`} {...props} />;
}

export function Campo({
  etiqueta,
  ayuda,
  error,
  className = "",
  ...props
}: ComponentProps<"input"> & { etiqueta: string; ayuda?: string; error?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-medium text-tinta">{etiqueta}</span>
      <input
        className="w-full rounded-xl border border-linea bg-white px-3 py-2.5 text-base outline-none focus:border-verde focus:ring-2 focus:ring-menta"
        aria-invalid={error ? true : undefined}
        {...props}
      />
      {error ? (
        <span className="mt-1 block text-sm text-error">{error}</span>
      ) : ayuda ? (
        <span className="mt-1 block text-sm text-gris">{ayuda}</span>
      ) : null}
    </label>
  );
}

export function Selector({
  etiqueta,
  error,
  children,
  className = "",
  ...props
}: ComponentProps<"select"> & { etiqueta: string; error?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-medium text-tinta">{etiqueta}</span>
      <select
        className="w-full rounded-xl border border-linea bg-white px-3 py-2.5 text-base outline-none focus:border-verde focus:ring-2 focus:ring-menta"
        {...props}
      >
        {children}
      </select>
      {error && <span className="mt-1 block text-sm text-error">{error}</span>}
    </label>
  );
}

export function Aviso({ tipo = "info", titulo, children }: { tipo?: "info" | "aviso" | "error"; titulo?: string; children: ReactNode }) {
  const estilos = {
    info: "bg-menta border-verde/20 text-tinta",
    aviso: "bg-ambar-claro border-ambar text-tinta",
    error: "bg-error-claro border-error/30 text-error",
  }[tipo];
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${estilos}`}>
      {titulo && <p className="font-semibold">{titulo}</p>}
      <div>{children}</div>
    </div>
  );
}

export function Tarjeta({ className = "", ...props }: ComponentProps<"section">) {
  return <section className={`rounded-2xl border border-linea bg-white p-5 ${className}`} {...props} />;
}

export function Etiqueta({ tono = "gris", children }: { tono?: "verde" | "gris" | "ambar"; children: ReactNode }) {
  const estilos = {
    verde: "bg-menta text-verde",
    gris: "bg-hueso text-gris",
    ambar: "bg-ambar-claro text-tinta",
  }[tono];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${estilos}`}>{children}</span>;
}
