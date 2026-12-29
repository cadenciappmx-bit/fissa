"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { Avatar } from "./avatar";
import { hayCambiosSinGuardar } from "./cambios";
import { Icono, type NombreIcono } from "./iconos";

export type EnlaceCuenta = { href: string; texto: string; icono: NombreIcono; insignia?: string; separarAntes?: boolean };

/**
 * Botón del avatar y su menú de cuenta. En escritorio es una tarjeta de 302 px alineada con el botón; en el celular,
 * un panel que sube desde abajo. Es un <dialog> modal: maneja el foco, Escape y el clic afuera, y al cerrarse
 * devuelve el foco al avatar. Cerrar sesión usa la sesión real (acción del servidor).
 */
export function MenuCuenta({
  nombre,
  detalle,
  rol,
  foto,
  enlaces,
  salir,
}: {
  nombre: string;
  detalle: string;
  rol: string;
  foto: string | null;
  enlaces: EnlaceCuenta[];
  salir: () => Promise<void>;
}) {
  const boton = useRef<HTMLButtonElement>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  function abrir() {
    const d = dialogo.current;
    const b = boton.current;
    if (!d || !b) return;
    const r = b.getBoundingClientRect();
    d.style.setProperty("--ancla-arriba", `${Math.round(r.bottom + 8)}px`);
    d.style.setProperty("--ancla-derecha", `${Math.max(12, Math.round(window.innerWidth - r.right))}px`);
    d.showModal();
    setAbierto(true);
  }
  const cerrar = () => dialogo.current?.close();

  function alSalir(e: FormEvent<HTMLFormElement>) {
    if (!confirmar && hayCambiosSinGuardar()) {
      e.preventDefault();
      setConfirmar(true);
    }
  }

  const corto = nombre.trim().split(/\s+/)[0];
  return (
    <>
      <button
        ref={boton}
        type="button"
        onClick={abrir}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-label={`Cuenta de ${nombre}`}
        className="group flex min-h-11 items-center gap-2.5 rounded-full p-1 pr-1 hover:bg-verde/[0.04] hover:shadow-[0_0_0_3px_rgb(11_110_91_/_0.07)] aria-expanded:bg-verde/[0.04] aria-expanded:shadow-[0_0_0_3px_rgb(11_110_91_/_0.07)] lg:pr-2"
      >
        <Avatar nombre={nombre} foto={foto} className="size-9 text-[13px] md:size-10 md:text-sm" />
        <span className="hidden min-w-0 text-left leading-tight lg:block">
          <span className="block max-w-40 truncate text-sm font-semibold text-tinta">{corto}</span>
          <span className="block max-w-40 truncate text-xs text-gris">{detalle}</span>
        </span>
        <Icono nombre="ChevronDown" className="hidden size-4 text-gris lg:block" />
      </button>

      <dialog
        ref={dialogo}
        aria-label="Menú de cuenta"
        onClose={() => {
          setAbierto(false);
          setConfirmar(false);
          boton.current?.focus();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) cerrar(); // clic en el velo
        }}
        className="fixed top-(--ancla-arriba) right-(--ancla-derecha) bottom-auto left-auto m-0 max-h-[calc(100dvh-78px)] w-[302px] max-w-[calc(100vw-24px)] origin-top-right overflow-y-auto rounded-[19px] border border-linea bg-white p-0 text-tinta shadow-flotante backdrop:bg-[#0e3625]/[0.03] open:animate-superficie max-md:top-auto max-md:right-0 max-md:bottom-0 max-md:left-0 max-md:max-h-[90dvh] max-md:w-full max-md:max-w-full max-md:rounded-b-none max-md:backdrop:bg-[#09291f]/25 max-md:open:animate-hoja"
      >
        <div className="p-2.5 max-md:px-4 max-md:pt-4 max-md:pb-[calc(18px+env(safe-area-inset-bottom))]">
          <div className="mb-2 flex items-center gap-3 rounded-xl bg-[#eff7f3] px-3 py-3.5">
            <Avatar nombre={nombre} foto={foto} className="size-11 text-sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-marca text-[15px] font-semibold tracking-[-0.04em]">{nombre}</p>
              <p className="truncate text-xs text-gris">
                {detalle}
                {rol && detalle !== rol ? ` · ${rol}` : ""}
              </p>
            </div>
            <button type="button" onClick={cerrar} aria-label="Cerrar menú" className="grid size-9 place-items-center rounded-full text-gris hover:bg-white">
              <Icono nombre="X" className="size-[18px]" />
            </button>
          </div>

          {confirmar ? (
            <div role="alert" className="space-y-3 rounded-xl border border-ambar/60 bg-ambar-claro p-3.5 text-sm">
              <p className="font-semibold">Tienes una captura sin terminar</p>
              <p className="text-gris">Si cierras sesión ahora, se pierde lo que llevas en la pantalla.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={cerrar} className="min-h-10 rounded-control bg-verde px-3.5 text-sm font-semibold text-white hover:bg-verde-oscuro">
                  Seguir aquí
                </button>
                <form action={salir}>
                  <button className="min-h-10 rounded-control border border-error/30 bg-white px-3.5 text-sm font-semibold text-error hover:bg-error-claro">
                    Salir de todos modos
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <nav aria-label="Cuenta">
              <ul>
                {enlaces.map((e) => (
                  <li key={e.href}>
                    {e.separarAntes && <hr className="mx-2 my-1.5 border-linea-suave" />}
                    <Link
                      href={e.href}
                      onClick={cerrar}
                      className="flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[13.5px] font-medium hover:bg-[#eff6f2] hover:text-verde max-md:min-h-12 max-md:text-[15px]"
                    >
                      <Icono nombre={e.icono} className="size-[19px] text-verde" />
                      <span className="flex-1">{e.texto}</span>
                      {e.insignia && <span className="rounded-lg bg-[#eff6f2] px-2 py-0.5 text-[11.5px] font-semibold text-verde">{e.insignia}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
              <hr className="mx-2 my-1.5 border-linea-suave" />
              <form action={salir} onSubmit={alSalir}>
                <button className="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[13.5px] font-medium text-error hover:bg-error-claro max-md:min-h-12 max-md:text-[15px]">
                  <Icono nombre="LogOut" className="size-[19px]" />
                  Cerrar sesión
                </button>
              </form>
            </nav>
          )}
        </div>
      </dialog>
    </>
  );
}
