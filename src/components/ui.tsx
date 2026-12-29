import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icono, type NombreIcono } from "@/components/sistema/iconos";

// Componentes base del sistema de diseño de fissa (DESIGN_SYSTEM.md). Toda pantalla nueva se arma con estos:
// así cada módulo conserva la misma identidad sin repetir clases.

const estilosBoton = {
  primario: "bg-verde text-white shadow-tarjeta hover:bg-verde-oscuro",
  secundario: "bg-white text-tinta border border-linea shadow-tarjeta hover:border-verde/50 hover:text-verde",
  suave: "bg-menta text-verde hover:bg-menta-fuerte",
  fantasma: "text-verde hover:bg-menta",
  peligro: "bg-white text-error border border-error/30 hover:bg-error-claro",
} as const;

type Variante = keyof typeof estilosBoton;
type ConIcono = { variante?: Variante; icono?: NombreIcono; chico?: boolean };

const base =
  "inline-flex items-center justify-center gap-2 rounded-control text-sm font-semibold whitespace-nowrap disabled:opacity-55 disabled:cursor-not-allowed disabled:shadow-none";
const tamano = (chico?: boolean) => (chico ? "min-h-9 px-3" : "min-h-11 px-4");

function contenido(icono: NombreIcono | undefined, children: ReactNode) {
  return (
    <>
      {icono && <Icono nombre={icono} className="size-[18px]" />}
      {children}
    </>
  );
}

export function Boton({ variante = "primario", icono, chico, className = "", children, ...props }: ComponentProps<"button"> & ConIcono) {
  return (
    <button className={`${base} ${tamano(chico)} ${estilosBoton[variante]} ${className}`} {...props}>
      {contenido(icono, children)}
    </button>
  );
}

export function BotonLink({ variante = "primario", icono, chico, className = "", children, ...props }: ComponentProps<typeof Link> & ConIcono) {
  return (
    <Link className={`${base} ${tamano(chico)} ${estilosBoton[variante]} ${className}`} {...props}>
      {contenido(icono, children)}
    </Link>
  );
}

/** Botón que es un enlace normal (para descargar archivos o abrir otro sitio, no para navegar en la app). */
export function BotonA({ variante = "primario", icono, chico, className = "", children, ...props }: ComponentProps<"a"> & ConIcono) {
  return (
    <a className={`${base} ${tamano(chico)} ${estilosBoton[variante]} ${className}`} {...props}>
      {contenido(icono, children)}
    </a>
  );
}

/** Clases de un campo de texto o selector: úsalas en inputs sueltos para que se vean igual que Campo. */
export const estiloCampo =
  "w-full min-h-11 rounded-control border border-linea bg-white px-3.5 py-2.5 text-base text-tinta shadow-tarjeta outline-none hover:border-gris/40 focus:border-verde focus:ring-3 focus:ring-menta aria-[invalid=true]:border-error sm:text-[15px]";

export function Campo({
  etiqueta,
  ayuda,
  error,
  className = "",
  ...props
}: ComponentProps<"input"> & { etiqueta: string; ayuda?: string; error?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-medium text-tinta">{etiqueta}</span>
      <input className={estiloCampo} aria-invalid={error ? true : undefined} {...props} />
      {error ? (
        <span className="mt-1.5 block text-sm text-error">{error}</span>
      ) : ayuda ? (
        <span className="mt-1.5 block text-sm text-gris">{ayuda}</span>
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
      <span className="mb-1.5 block text-sm font-medium text-tinta">{etiqueta}</span>
      <select className={estiloCampo} aria-invalid={error ? true : undefined} {...props}>
        {children}
      </select>
      {error && <span className="mt-1.5 block text-sm text-error">{error}</span>}
    </label>
  );
}

const AVISOS = {
  info: { caja: "bg-menta/70 border-verde/15 text-tinta", icono: "CircleCheck", color: "text-verde" },
  aviso: { caja: "bg-ambar-claro border-ambar/60 text-tinta", icono: "TriangleAlert", color: "text-[#9a6a00]" },
  error: { caja: "bg-error-claro border-error/25 text-error", icono: "CircleX", color: "text-error" },
} as const;

/** Mensaje en la página. Los errores se anuncian como alerta; lo demás, como estado. */
export function Aviso({ tipo = "info", titulo, children }: { tipo?: "info" | "aviso" | "error"; titulo?: string; children: ReactNode }) {
  const a = AVISOS[tipo];
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={`flex gap-3 rounded-2xl border px-4 py-3 text-sm animate-aparecer ${a.caja}`}>
      <Icono nombre={a.icono} className={`mt-px size-[18px] ${a.color}`} />
      <div className="min-w-0 flex-1">
        {titulo && <p className="font-semibold">{titulo}</p>}
        <div className={titulo ? "mt-0.5" : ""}>{children}</div>
      </div>
    </div>
  );
}

export function Tarjeta({ className = "", ...props }: ComponentProps<"section">) {
  return <section className={`rounded-tarjeta border border-linea bg-white p-5 shadow-tarjeta sm:p-6 ${className}`} {...props} />;
}

export function Etiqueta({ tono = "gris", children }: { tono?: "verde" | "gris" | "ambar" | "rojo"; children: ReactNode }) {
  const estilos = {
    verde: "bg-menta text-verde",
    gris: "bg-hueso text-gris ring-1 ring-inset ring-linea",
    ambar: "bg-ambar-claro text-[#7a5300]",
    rojo: "bg-error-claro text-error",
  }[tono];
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${estilos}`}>{children}</span>;
}

/** Encabezado de cada pantalla: título en Sora, una línea de contexto y las acciones principales a la derecha. */
export function EncabezadoPagina({
  titulo,
  descripcion,
  acciones,
  volver,
  etiqueta,
}: {
  titulo: ReactNode;
  /** Estado junto al título (Timbrada, Cancelada…), fuera del encabezado para que no forme parte de su nombre. */
  etiqueta?: ReactNode;
  descripcion?: ReactNode;
  acciones?: ReactNode;
  volver?: { href: string; texto: string };
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {volver && <Volver href={volver.href}>{volver.texto}</Volver>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="titulo-pagina">{titulo}</h1>
          {etiqueta}
        </div>
        {descripcion && <p className="mt-1.5 max-w-3xl text-[15px] text-gris">{descripcion}</p>}
      </div>
      {acciones && <div className="flex w-full flex-wrap gap-2.5 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">{acciones}</div>}
    </div>
  );
}

/** Enlace para regresar a la pantalla anterior (arriba del título). */
export function Volver({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="mb-2 inline-flex min-h-8 items-center gap-1 rounded-lg text-sm font-medium text-verde hover:underline">
      <Icono nombre="ChevronRight" className="size-4 rotate-180" />
      {children}
    </Link>
  );
}

/** Título de una tarjeta o sección, con acción opcional a la derecha («Ver todas →»). */
export function TituloSeccion({ children, accion, id }: { children: ReactNode; accion?: ReactNode; id?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="font-marca text-lg font-semibold tracking-[-0.035em] text-tinta">
        {children}
      </h2>
      {accion}
    </div>
  );
}

/** Estado vacío: un icono en menta, qué pasa y qué hacer. */
export function Vacio({ icono = "FileText", titulo, children, accion }: { icono?: NombreIcono; titulo: string; children?: ReactNode; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-menta text-verde">
        <Icono nombre={icono} className="size-6" />
      </span>
      <p className="mt-1 font-marca font-semibold tracking-[-0.03em]">{titulo}</p>
      {children && <div className="max-w-md text-sm text-gris">{children}</div>}
      {accion && <div className="mt-2">{accion}</div>}
    </div>
  );
}

/** Lista con renglones separados dentro de una tarjeta (pacientes, conceptos, facturas en celular…). */
export const estiloLista = "divide-y divide-linea-suave overflow-hidden rounded-tarjeta border border-linea bg-white shadow-tarjeta";
/** Renglón que es un enlace dentro de estiloLista. */
export const estiloRenglon = "flex items-center gap-3 px-4 py-3.5 hover:bg-hueso/70 sm:px-5";

/** Tabla de datos: encabezado gris claro, importes alineados a la derecha con la clase «cifra». */
export const estiloTabla = {
  envoltura: "overflow-x-auto",
  tabla: "w-full text-left text-sm",
  encabezado: "border-y border-linea-suave bg-hueso/60 text-[13px] text-gris [&_th]:px-5 [&_th]:py-2.5 [&_th]:font-medium",
  cuerpo: "divide-y divide-linea-suave [&_td]:px-5 [&_td]:py-3.5",
} as const;

/** Pestañas de filtro (segmentadas). Cada una es un enlace con aria-current en la activa. */
export function Pestanas({ etiqueta, items }: { etiqueta: string; items: { href: string; texto: string; activo: boolean; cuenta?: number }[] }) {
  return (
    <nav aria-label={etiqueta} className="flex flex-wrap gap-1">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={i.activo ? "page" : undefined}
          className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium ${
            i.activo ? "bg-menta text-verde" : "text-gris hover:bg-hueso hover:text-tinta"
          }`}
        >
          {i.texto}
          {i.cuenta ? <span className={`cifra text-xs ${i.activo ? "text-verde" : "text-gris"}`}>{i.cuenta}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
