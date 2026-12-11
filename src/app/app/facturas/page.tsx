import type { Metadata } from "next";
import Link from "next/link";
import { Aviso, BotonLink, Etiqueta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import { ESTADO_FACTURA, folioDe } from "./etiquetas";

export const metadata: Metadata = { title: "Facturas" };

const FILTROS = [
  { clave: "todas", texto: "Todas" },
  { clave: "timbradas", texto: "Timbradas" },
  { clave: "pendientes", texto: "Por timbrar" },
  { clave: "publico", texto: "Ventas al público" },
] as const;

const ESTADOS = {
  todas: undefined,
  timbradas: "TIMBRADA",
  pendientes: "BORRADOR",
  publico: "VENTA_PUBLICO",
} as const;

export default async function Facturas({ searchParams }: PageProps<"/app/facturas">) {
  const { profesional } = await requerirProfesional("facturar");
  const parametros = await searchParams;
  const filtro = (FILTROS.find((f) => f.clave === parametros.ver)?.clave ?? "todas") as keyof typeof ESTADOS;
  const facturas = await db.factura.findMany({
    where: { profesionalId: profesional.id, ...(ESTADOS[filtro] ? { estado: ESTADOS[filtro] } : {}) },
    orderBy: { creado: "desc" },
    take: 200,
    include: { paciente: { select: { nombre: true } } },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Facturas</h1>
          <p className="text-gris">Lo que has facturado y lo que espera datos del paciente.</p>
        </div>
        <BotonLink href="/app/facturar">Facturar</BotonLink>
      </div>
      {parametros.descartada && <Aviso>Borrador descartado.</Aviso>}
      <nav className="flex flex-wrap gap-2" aria-label="Filtrar facturas">
        {FILTROS.map((f) => (
          <Link
            key={f.clave}
            href={f.clave === "todas" ? "/app/facturas" : `/app/facturas?ver=${f.clave}`}
            aria-current={filtro === f.clave ? "page" : undefined}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${filtro === f.clave ? "bg-menta text-verde" : "bg-white text-gris hover:text-tinta"}`}
          >
            {f.texto}
          </Link>
        ))}
      </nav>
      {facturas.length === 0 ? (
        <p className="text-gris">{filtro === "todas" ? "Aún no tienes facturas." : "No hay facturas aquí."}</p>
      ) : (
        <ul className="divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-white">
          {facturas.map((f) => {
            const e = ESTADO_FACTURA[f.estado];
            return (
              <li key={f.id}>
                <Link href={`/app/facturas/${f.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-hueso">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{f.receptorNombre && f.estado !== "BORRADOR" ? f.receptorNombre : (f.paciente?.nombre ?? "Público en general")}</span>
                    <span className="block text-sm text-gris">
                      {folioDe(f)} · {fechaCorta(f.timbrada ?? f.creado)}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
                    <span className="font-semibold">{pesos(f.total)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
