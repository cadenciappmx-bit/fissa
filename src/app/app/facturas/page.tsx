import type { Metadata } from "next";
import Link from "next/link";
import { Aviso, Boton, BotonLink, Etiqueta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import { saldoDe } from "@/lib/fiscal/pagos";
import { puede } from "@/lib/permisos";
import { ESTADO_FACTURA, folioDe } from "./etiquetas";

export const metadata: Metadata = { title: "Facturas" };

const FILTROS = [
  { clave: "todas", texto: "Todas" },
  { clave: "timbradas", texto: "Timbradas" },
  { clave: "pendientes", texto: "Por timbrar" },
  { clave: "cobrar", texto: "Por cobrar" },
  { clave: "publico", texto: "Ventas al público" },
  { clave: "canceladas", texto: "Canceladas" },
] as const;

/** Los últimos 12 meses en la Ciudad de México, del más reciente al más viejo: [«2026-12», «diciembre de 2026»]. */
function mesesRecientes(): [string, string][] {
  const hoy = new Date(Date.now() - 6 * 3_600_000); // UTC−6
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - i, 1, 12));
    const clave = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    return [clave, d.toLocaleDateString("es-MX", { month: "long", year: "numeric", timeZone: "UTC" })];
  });
}

const ESTADOS = {
  todas: undefined,
  timbradas: "TIMBRADA",
  pendientes: "BORRADOR",
  cobrar: "TIMBRADA",
  publico: "VENTA_PUBLICO",
  canceladas: "CANCELADA",
} as const;

export default async function Facturas({ searchParams }: PageProps<"/app/facturas">) {
  const { usuario, profesional } = await requerirProfesional("facturar");
  const parametros = await searchParams;
  const filtro = (FILTROS.find((f) => f.clave === parametros.ver)?.clave ?? "todas") as keyof typeof ESTADOS;
  const todas = await db.factura.findMany({
    where: {
      profesionalId: profesional.id,
      ...(ESTADOS[filtro] ? { estado: ESTADOS[filtro] } : {}),
      ...(filtro === "cobrar" ? { metodoPago: "PPD" } : {}),
    },
    orderBy: { creado: "desc" },
    take: 200,
    include: { paciente: { select: { nombre: true } }, pagos: { where: { cancelado: null, uuidComplemento: { not: null } }, select: { monto: true, cancelado: true } } },
  });
  const conSaldo = todas.map((f) => ({ ...f, saldo: f.metodoPago === "PPD" && f.estado === "TIMBRADA" ? saldoDe(f.total, f.pagos).saldo : 0 }));
  const facturas = filtro === "cobrar" ? conSaldo.filter((f) => f.saldo > 0) : conSaldo;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Facturas</h1>
          <p className="text-gris">Lo que has facturado y lo que espera datos del paciente.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <BotonLink href="/app/facturas/globales" variante="secundario">
            Facturas globales
          </BotonLink>
          <BotonLink href="/app/facturar">Facturar</BotonLink>
        </div>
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
                    {f.saldo > 0 && <Etiqueta tono="ambar">Falta {pesos(f.saldo)}</Etiqueta>}
                    {f.cancelacionSolicitada && f.estado === "TIMBRADA" && <Etiqueta tono="ambar">Cancelación pendiente</Etiqueta>}
                    <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
                    <span className={`font-semibold ${f.estado === "CANCELADA" ? "text-gris line-through" : ""}`}>{pesos(f.total)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {puede(usuario.rol, "resumen") && (
        <form action="/app/facturas/descargar" method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border border-linea bg-white p-5">
          <label className="block min-w-48 flex-1">
            <span className="mb-1 block text-sm font-medium">Descargar todas las de un mes (XML y PDF en un ZIP)</span>
            <select name="mes" className="w-full rounded-xl border border-linea bg-white px-3 py-2.5 text-base outline-none focus:border-verde focus:ring-2 focus:ring-menta">
              {mesesRecientes().map(([clave, texto]) => (
                <option key={clave} value={clave}>
                  {texto}
                </option>
              ))}
            </select>
          </label>
          <Boton type="submit" variante="secundario">
            Descargar ZIP
          </Boton>
          <p className="w-full text-sm text-gris">Para guardarlas o mandárselas a quien te lleva la contabilidad.</p>
        </form>
      )}
    </div>
  );
}
