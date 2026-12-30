"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Logotipo, Simbolo } from "@/components/marca";
import { Icono, type NombreIcono } from "./iconos";
import { MenuCuenta, type EnlaceCuenta } from "./menu-cuenta";
import { ProveedorAvisos } from "./avisos";
import { BotonIssa, Issa } from "@/components/issa/issa";
import type { Permiso } from "@/lib/permisos";

export type ItemMenu = { href: string; texto: string; icono: NombreIcono; corto?: string; exacto?: boolean };
export type GrupoMenu = { titulo: string; items: ItemMenu[] };

type Props = {
  /** Rutas que no están en el menú pero merecen su nombre en la ruta superior (Alta, Facturas globales…). */
  migas?: { prefijo: string; grupo: string; texto: string }[];
  inicio: string;
  grupos: GrupoMenu[];
  pie: ItemMenu[];
  /** Lo que va abajo en el celular (hasta 3; luego Issa, si está, y al final «Más»). */
  barraMovil: ItemMenu[];
  espacio: { titulo: string; detalle: string; icono: NombreIcono };
  cuenta: { nombre: string; detalle: string; rol: string; foto: string | null; enlaces: EnlaceCuenta[]; salir: () => Promise<void> };
  compacto: boolean;
  /** Issa, la asistente: una sola por cuenta (al cambiar de cuenta se vuelve a montar y borra la conversación). */
  issa?: { cuenta: string; permisos: Permiso[] };
  children: ReactNode;
};

const activo = (ruta: string, i: ItemMenu) => (i.exacto ? ruta === i.href : ruta === i.href || ruta.startsWith(i.href + "/"));

/** El marco del panel privado: barra lateral agrupada, barra superior con la ruta y el avatar, y en el celular barra inferior y cajón. */
export function Panel({ inicio, grupos, pie, barraMovil, espacio, cuenta, compacto: compactoInicial, migas = [], issa, children }: Props) {
  const ruta = usePathname();
  const [compacto, setCompacto] = useState(compactoInicial);
  const cajon = useRef<HTMLDialogElement>(null);
  // El contenido del cajón solo existe mientras está abierto (no duplica el menú para lectores de pantalla).
  const [cajonAbierto, setCajonAbierto] = useState(false);
  const abrirCajon = () => {
    setCajonAbierto(true);
    cajon.current?.showModal();
  };
  const todos = [...grupos.flatMap((g) => g.items.map((i) => ({ ...i, grupo: g.titulo }))), ...pie.map((i) => ({ ...i, grupo: "Cuenta" }))];
  // La sección actual: la ruta más larga que coincida.
  const actual = todos.filter((i) => activo(ruta, i)).sort((a, b) => b.href.length - a.href.length)[0];
  const extra = migas.filter((m) => ruta === m.prefijo || ruta.startsWith(m.prefijo + "/")).sort((a, b) => b.prefijo.length - a.prefijo.length)[0];
  const miga = extra && (!actual || extra.prefijo.length > actual.href.length) ? extra : actual;

  // Al navegar se cierra el cajón del celular.
  useEffect(() => {
    if (cajon.current?.open) cajon.current.close();
  }, [ruta]);

  function alternar() {
    const nuevo = !compacto;
    setCompacto(nuevo);
    document.cookie = `fissa_barra=${nuevo ? "compacta" : "completa"}; path=/; max-age=31536000; samesite=lax`;
  }

  const enlace = (i: ItemMenu, enCajon = false) => {
    const esActivo = actual?.href === i.href;
    return (
      <Link
        key={i.href}
        href={i.href}
        aria-current={esActivo ? "page" : undefined}
        title={enCajon ? undefined : i.texto}
        className={`group/item flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium ${
          esActivo ? "bg-menta font-semibold text-verde" : "text-tinta hover:bg-hueso"
        } ${enCajon ? "" : "md:max-lg:justify-center md:max-lg:px-0 group-data-[compacto=true]/panel:lg:justify-center group-data-[compacto=true]/panel:lg:px-0"}`}
      >
        <Icono nombre={i.icono} className={`size-5 ${esActivo ? "text-verde" : "text-[#4c5a54] group-hover/item:text-tinta"}`} />
        <span className={enCajon ? "" : "md:max-lg:sr-only group-data-[compacto=true]/panel:lg:sr-only"}>{i.texto}</span>
      </Link>
    );
  };

  const contenidoBarra = (enCajon = false) => {
    const oculto = enCajon ? "" : "md:max-lg:hidden group-data-[compacto=true]/panel:lg:hidden";
    return (
      <>
        <div className={`flex h-16 shrink-0 items-center px-5 ${enCajon ? "" : "md:max-lg:justify-center md:max-lg:px-0 group-data-[compacto=true]/panel:lg:justify-center group-data-[compacto=true]/panel:lg:px-0"}`}>
          <Link href={inicio} aria-label="fissa, inicio" className="rounded-lg">
            <Logotipo className={`text-[26px] ${oculto}`} />
            {!enCajon && <Simbolo className="hidden size-8 md:max-lg:block group-data-[compacto=true]/panel:lg:block" />}
          </Link>
        </div>
        <div className={`mx-4 mt-2 mb-5 flex items-center gap-3 rounded-2xl border border-linea bg-white p-3 shadow-tarjeta ${oculto}`}>
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-menta text-verde">
            <Icono nombre={espacio.icono} className="size-5" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-semibold">{espacio.titulo}</span>
            <span className="block truncate text-xs text-gris">{espacio.detalle}</span>
          </span>
        </div>
        <nav aria-label="Secciones" className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 pb-4">
          {grupos.map((g) => (
            <div key={g.titulo}>
              <p className={`mb-1.5 px-3 text-[11px] font-semibold tracking-[0.12em] text-gris uppercase ${oculto}`}>{g.titulo}</p>
              {!enCajon && <hr className="mx-3 mb-2 hidden border-linea md:max-lg:block group-data-[compacto=true]/panel:lg:block" />}
              <div className="flex flex-col gap-0.5">{g.items.map((i) => enlace(i, enCajon))}</div>
            </div>
          ))}
          <div className="mt-auto flex flex-col gap-0.5 border-t border-linea pt-3">{pie.map((i) => enlace(i, enCajon))}</div>
        </nav>
      </>
    );
  };

  return (
    <ProveedorAvisos>
      <div data-compacto={compacto} className="group/panel flex min-h-dvh flex-1">
        {/* Barra lateral: tablet en iconos; escritorio completa o en iconos, como la deje la persona */}
        <aside className="hidden w-[76px] shrink-0 border-r border-linea bg-white md:block lg:w-[272px] group-data-[compacto=true]/panel:lg:w-[76px]">
          <div className="sticky top-0 flex h-dvh flex-col">{contenidoBarra()}</div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-linea bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-10">
            <button
              type="button"
              onClick={abrirCajon}
              aria-label="Abrir menú"
              className="-ml-1 grid size-11 place-items-center rounded-xl text-tinta hover:bg-hueso md:hidden"
            >
              <Icono nombre="Menu" className="size-6" />
            </button>
            <Link href={inicio} aria-label="fissa, inicio" className="md:hidden">
              <Logotipo className="text-[22px]" />
            </Link>
            <button
              type="button"
              onClick={alternar}
              aria-label={compacto ? "Mostrar el menú completo" : "Compactar el menú"}
              aria-pressed={compacto}
              className="hidden size-10 place-items-center rounded-xl text-gris hover:bg-hueso hover:text-tinta lg:grid"
            >
              <Icono nombre={compacto ? "PanelLeftOpen" : "PanelLeftClose"} className="size-5" />
            </button>
            <span aria-hidden className="hidden h-6 w-px bg-linea lg:block" />
            <nav aria-label="Ruta" className="hidden min-w-0 items-center gap-2 text-sm md:flex">
              <span className="truncate text-gris">{miga?.grupo ?? grupos[0]?.titulo}</span>
              {miga && (
                <>
                  <Icono nombre="ChevronRight" className="size-4 text-gris" />
                  <span className="truncate font-medium text-tinta" aria-current="page">
                    {miga.texto}
                  </span>
                </>
              )}
            </nav>
            <div className="ml-auto flex items-center gap-2">
              <MenuCuenta {...cuenta} />
            </div>
          </header>

          <main id="contenido" className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-6 pb-28 sm:px-6 md:pb-28 lg:px-10 lg:pt-9">
            {children}
          </main>
        </div>

        {/* Celular: barra inferior con lo de todos los días y «Más» para el resto */}
        <nav
          aria-label="Accesos"
          className={`fixed inset-x-0 bottom-0 z-20 grid ${issa ? "grid-cols-5" : "grid-cols-4"} border-t border-linea bg-white/95 px-2 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] backdrop-blur-md md:hidden`}
        >
          {barraMovil.slice(0, 3).map((i) => {
            const esActivo = actual?.href === i.href;
            return (
              <Link key={i.href} href={i.href} aria-current={esActivo ? "page" : undefined} className="flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium">
                <span className={`grid h-8 w-14 place-items-center rounded-full ${esActivo ? "bg-menta text-verde" : "text-[#4c5a54]"}`}>
                  <Icono nombre={i.icono} className="size-[22px]" />
                </span>
                <span className={esActivo ? "font-semibold text-verde" : "text-gris"}>{i.corto ?? i.texto}</span>
              </Link>
            );
          })}
          {issa && <BotonIssa />}
          <button type="button" onClick={abrirCajon} className="flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium text-gris">
            <span className="grid h-8 w-14 place-items-center rounded-full text-[#4c5a54]">
              <Icono nombre="Menu" className="size-[22px]" />
            </span>
            Más
          </button>
        </nav>

        {/* En computadora, la burbuja fija abajo a la derecha; el contenido deja libre esa esquina (md:pb-28). */}
        {issa && <Issa key={issa.cuenta} permisos={issa.permisos} />}

        <dialog
          ref={cajon}
          aria-label="Menú"
          onClose={() => setCajonAbierto(false)}
          onClick={(e) => {
            if (e.target === e.currentTarget) cajon.current?.close();
          }}
          className="fixed inset-y-0 right-auto left-0 m-0 h-dvh max-h-dvh w-[86vw] max-w-[320px] bg-white p-0 shadow-flotante backdrop:bg-[#09291f]/30 open:animate-[cajon_200ms_var(--ease-fissa)] md:hidden"
        >
          <div className="flex h-full flex-col">
            <button
              type="button"
              onClick={() => cajon.current?.close()}
              aria-label="Cerrar menú"
              className="absolute top-3 right-3 grid size-10 place-items-center rounded-full text-gris hover:bg-hueso"
            >
              <Icono nombre="X" className="size-5" />
            </button>
            {cajonAbierto && contenidoBarra(true)}
          </div>
        </dialog>
      </div>
    </ProveedorAvisos>
  );
}
