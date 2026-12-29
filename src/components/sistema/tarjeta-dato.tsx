import Link from "next/link";
import type { ReactNode } from "react";
import { Icono, type NombreIcono } from "./iconos";

// Cifra principal del tablero (Facturado, Para apartar, IVA, Por cobrar), al estilo de un estado de cuenta:
// el importe en Sora, grande y alineado; abajo una nota y la flecha si lleva a su detalle.
const TONOS = {
  destacada: { caja: "bg-verde text-white border-verde", icono: "bg-white/12 text-white", nota: "text-white/90", flecha: "text-white" },
  menta: { caja: "bg-menta border-[#cfe7dd] text-tinta", icono: "bg-white/70 text-verde", nota: "text-verde", flecha: "text-verde" },
  blanca: { caja: "bg-white border-linea text-tinta", icono: "bg-hueso text-verde", nota: "text-verde", flecha: "text-verde" },
} as const;

export function TarjetaDato({
  etiqueta,
  valor,
  nota,
  icono,
  tono = "blanca",
  href,
  notaApagada = false,
}: {
  etiqueta: string;
  valor: string;
  nota: ReactNode;
  icono: NombreIcono;
  tono?: keyof typeof TONOS;
  href?: string;
  notaApagada?: boolean;
}) {
  const t = TONOS[tono];
  const cuerpo = (
    <>
      {tono === "destacada" && (
        <svg aria-hidden="true" viewBox="0 0 120 120" className="pointer-events-none absolute -top-10 -right-8 size-44 text-white/15">
          {[20, 30, 40, 50, 60].map((r) => (
            <circle key={r} cx="90" cy="30" r={r} fill="none" stroke="currentColor" strokeWidth="0.8" />
          ))}
        </svg>
      )}
      <p className="relative flex items-center gap-2.5 text-[15px] font-medium">
        <span className={`grid size-9 place-items-center rounded-xl ${t.icono}`}>
          <Icono nombre={icono} className="size-[18px]" />
        </span>
        <span className="first-letter:uppercase">{etiqueta}</span>
      </p>
      <p className="cifra relative mt-4 font-marca text-[30px] leading-none font-semibold tracking-[-0.05em] sm:text-[34px]">{valor}</p>
      <p className={`relative mt-4 flex items-center justify-between gap-2 text-sm ${notaApagada ? (tono === "destacada" ? "text-white/80" : "text-gris") : t.nota}`}>
        <span className="min-w-0 first-letter:uppercase">{nota}</span>
        {href && <Icono nombre="ArrowUpRight" className={`size-4 shrink-0 ${t.flecha}`} />}
      </p>
    </>
  );
  const clases = `relative block overflow-hidden rounded-tarjeta border p-5 shadow-tarjeta ${t.caja}`;
  return href ? (
    <Link href={href} className={`${clases} hover:shadow-realce ${tono === "destacada" ? "hover:bg-verde-oscuro" : "hover:border-verde/40"}`}>
      {cuerpo}
    </Link>
  ) : (
    <div className={clases}>{cuerpo}</div>
  );
}
