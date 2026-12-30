"use client";
// Issa en el panel: una sola instancia del componente del kit (issa-assistant.js) para toda el área privada.
// Se monta en el cliente, sigue viva al navegar y se reinicia al cambiar de cuenta (Panel le pone key por cuenta).
// Responde con el servicio de Fissa (preguntarIssa): guía local y cifras con permisos, sin modelo de IA.
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { ACCIONES_ISSA, ACCION_FACTURAS_MES, accionPorClave, permitida, sugerenciasPara } from "@/lib/issa/catalogo";
import { preguntarIssa } from "@/lib/issa/acciones";
import type { RespuestaIssa } from "@/lib/issa/respuestas";
import type { Permiso } from "@/lib/permisos";

type AccionElemento = { label: string; run: () => void };
type ElementoIssa = HTMLElement & {
  suggestions: string[];
  actions: Record<string, AccionElemento>;
  respond: ((pregunta: string, opciones: { signal: AbortSignal }) => Promise<RespuestaIssa>) | null;
  trigger?: HTMLElement | null;
  open(): void;
  close(): void;
  reset(): void;
};
type Avatar = { set(estado: string, repetir?: boolean): void; pause(parar?: boolean): void; destroy(): void };
declare global {
  interface Window {
    IssaMotion?: { mount(canvas: HTMLCanvasElement, opciones?: { compact?: boolean; shadow?: boolean }): Avatar };
  }
}

const ESPERA_MAXIMA = 15_000;
const ID_DISPARADOR = "issa-disparador";

let carga: Promise<void> | null = null;
/** Carga el personaje y el componente una sola vez, solo en el navegador. */
function cargarIssa(): Promise<void> {
  carga ??= import("./issa-motion.js").then(() => import("./issa-assistant.js")).then(() => customElements.whenDefined("fissa-issa")).then(() => undefined);
  return carga;
}

const elemento = () => document.querySelector<ElementoIssa>("fissa-issa");

function conTiempo<T>(promesa: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolver, rechazar) => {
    const reloj = setTimeout(() => rechazar(new Error("Issa tardó demasiado")), ESPERA_MAXIMA);
    signal.addEventListener("abort", () => (clearTimeout(reloj), rechazar(signal.reason)), { once: true });
    promesa.then(resolver, rechazar).finally(() => clearTimeout(reloj));
  });
}

export function Issa({ permisos }: { permisos: Permiso[] }) {
  const ruta = usePathname();
  const router = useRouter();
  const contenedor = useRef<HTMLDivElement>(null);
  const issa = useRef<ElementoIssa | null>(null);
  const rutaActual = useRef(ruta);
  const permisosActuales = useRef(permisos);

  useEffect(() => {
    let vivo = true;
    const accion = (href: string): AccionElemento["run"] => () => router.push(href);
    cargarIssa().then(() => {
      if (!vivo || !contenedor.current) return;
      const el = document.createElement("fissa-issa") as ElementoIssa;
      el.setAttribute("trigger-externo", "");
      el.style.setProperty("--issa-z", "30");
      contenedor.current.append(el);
      el.trigger = document.getElementById(ID_DISPARADOR);
      // Solo se registran las acciones que este usuario puede abrir; el servidor contesta con su clave.
      el.actions = Object.fromEntries(
        ACCIONES_ISSA.filter((a) => permitida(a, permisosActuales.current)).map((a) => [a.clave, { label: a.etiqueta, run: accion(a.href) }]),
      );
      el.suggestions = sugerenciasPara(rutaActual.current, permisosActuales.current);
      el.respond = async (pregunta, { signal }) => {
        const r = await conTiempo(preguntarIssa({ pregunta, ruta: rutaActual.current }), signal);
        if (r.action && ACCION_FACTURAS_MES.test(r.action) && !el.actions[r.action]) {
          const a = accionPorClave(r.action);
          if (a && permitida(a, permisosActuales.current)) el.actions[r.action] = { label: a.etiqueta, run: accion(a.href) };
        }
        return r;
      };
      issa.current = el;
    });
    return () => {
      vivo = false;
      // Al salir o cambiar de cuenta: se cierra, se borra la conversación y se descartan respuestas pendientes.
      issa.current?.remove();
      issa.current = null;
    };
  }, [router]);

  useEffect(() => {
    rutaActual.current = ruta;
    if (issa.current) issa.current.suggestions = sugerenciasPara(ruta, permisosActuales.current);
  }, [ruta]);

  return <div ref={contenedor} data-issa="" />;
}

/** El botón de Issa en la barra inferior del celular (4.º lugar, entre Facturas y Más). */
export function BotonIssa() {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const boton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let vivo = true;
    let avatar: Avatar | undefined;
    boton.current?.setAttribute("aria-expanded", "false");
    cargarIssa().then(() => {
      if (!vivo || !lienzo.current || !window.IssaMotion) return;
      avatar = window.IssaMotion.mount(lienzo.current, { compact: true, shadow: false });
      const el = elemento();
      if (el) el.trigger = boton.current;
    });
    return () => {
      vivo = false;
      avatar?.destroy();
    };
  }, []);

  return (
    <button
      ref={boton}
      id={ID_DISPARADOR}
      type="button"
      aria-haspopup="dialog"
      aria-label="Pregúntale a Issa"
      onClick={() => elemento()?.open()}
      className="flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold text-verde"
    >
      <span className="grid h-8 w-14 place-items-center">
        <canvas ref={lienzo} aria-hidden className="-mt-1 size-10" />
      </span>
      Issa
    </button>
  );
}
