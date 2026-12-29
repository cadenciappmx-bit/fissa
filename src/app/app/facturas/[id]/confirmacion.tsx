"use client";

import { useEffect, useRef } from "react";
import { Sello } from "@/components/sistema/sello";
import { Icono } from "@/components/sistema/iconos";

/**
 * Confirmación de timbrado. Solo se monta cuando la factura ya está TIMBRADA y tiene UUID (lo decide el servidor),
 * así que la palomita nunca se adelanta a la respuesta real. La animación corre una vez por factura y pestaña: al
 * recargar, la palomita ya aparece dibujada. El correo se confirma solo si de verdad salió; si falló, se ofrece reenviar sin volver a timbrar.
 */
export function ConfirmacionTimbrado({
  id,
  folio,
  total,
  correo,
  correoFallo,
}: {
  id: string;
  folio: string;
  total: string;
  correo: string | null;
  correoFallo: boolean;
}) {
  const sello = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const clave = `fissa_timbrada_${id}`;
    try {
      if (sessionStorage.getItem(clave)) sello.current?.setAttribute("data-visto", "");
      else sessionStorage.setItem(clave, "1");
    } catch {
      // sin almacenamiento: se anima como la primera vez
    }
  }, [id]);
  return (
    <section role="status" aria-labelledby="titulo-timbrada" className="flex flex-col items-center gap-4 rounded-tarjeta border border-[#cfe7dd] bg-menta px-5 py-6 text-center sm:flex-row sm:text-left">
      <div ref={sello} className="shrink-0">
        <Sello estado="confirmado" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 id="titulo-timbrada" className="font-marca text-xl font-semibold tracking-[-0.04em] text-verde">
          Factura timbrada
        </h2>
        <p className="cifra mt-1 text-[15px] text-tinta">
          {folio} · {total} MXN
        </p>
        {correo ? (
          <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm text-gris">
            <Icono nombre="Send" className="size-4 text-verde" />
            Ya se la mandamos por correo a {correo}.
          </p>
        ) : correoFallo ? (
          <p className="mt-1.5 text-sm text-[#8a5d00]">El correo no salió: puedes reenviarlo abajo sin volver a timbrar.</p>
        ) : (
          <p className="mt-1.5 text-sm text-gris">Compártela con tu paciente aquí abajo.</p>
        )}
      </div>
      <a href="#entregar" className="inline-flex min-h-11 items-center gap-2 rounded-control bg-verde px-4 text-sm font-semibold text-white hover:bg-verde-oscuro">
        <Icono nombre="Send" className="size-[18px]" />
        Compartir
      </a>
    </section>
  );
}
