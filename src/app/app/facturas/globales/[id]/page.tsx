import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import catalogos from "../../../../../../data/sat/catalogos.json";
import { Aviso, BotonA, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { conPunto, fechaConHora, fechaCorta } from "@/lib/fechas";
import { comprobanteDeGlobal, ticketDeVenta } from "@/lib/facturacion/comprobante";
import { esDePrueba } from "@/lib/facturacion/entregar";
import { ETIQUETA_TRATAMIENTO } from "@/lib/fiscal/iva";
import { NOMBRE_PERIODICIDAD, periodoDe, plazoGlobal } from "@/lib/fiscal/periodos";
import { ESTADO_GLOBAL } from "../../etiquetas";
import { BotonTimbrarGlobales } from "../formularios";

export const metadata: Metadata = { title: "Factura global" };

export default async function DetalleGlobal({ params }: PageProps<"/app/facturas/globales/[id]">) {
  const { profesional } = await requerirProfesional("facturar");
  const { id } = await params;
  const g = await db.facturaGlobal.findFirst({
    where: { id, profesionalId: profesional.id },
    include: {
      consultorio: { select: { nombre: true } },
      ventas: { include: { renglones: true }, orderBy: { creado: "asc" } },
      reexpedida: { select: { id: true, serie: true, folio: true } },
      reemplaza: { select: { id: true, serie: true, folio: true } },
    },
  });
  if (!g) notFound();
  const e = ESTADO_GLOBAL[g.estado];
  const periodo = periodoDe(g.inicio, g.periodicidad);
  const vigentes = g.ventas.filter((v) => v.estado === "VENTA_PUBLICO");
  const comprobante = comprobanteDeGlobal(g, vigentes);
  const porTicket = new Map(g.ventas.map((v) => [ticketDeVenta(v), v]));
  const forma = catalogos.formasPago.find((x) => x.clave === comprobante.formaPago)?.descripcion;
  const timbrada = g.estado !== "ABIERTA";

  return (
    <div className="space-y-6">
      <div>
        <Link href="/app/facturas/globales" className="text-sm text-verde hover:underline">
          ← Facturas globales
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{g.folio ? `Factura global ${g.serie}-${g.folio}` : "Factura global"}</h1>
          <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
        </div>
        <p className="text-sm text-gris">
          {NOMBRE_PERIODICIDAD[g.periodicidad]} · {periodo.nombre} · {g.consultorio.nombre}
          {g.timbrada ? ` · timbrada el ${fechaConHora(g.timbrada)}` : ""}
        </p>
      </div>

      {g.estado === "CANCELADA" && (
        <div role="status" className="rounded-xl border border-error/30 bg-error-claro px-4 py-3 text-sm text-error">
          <p className="font-semibold">Cancelada{g.cancelada ? ` el ${fechaConHora(g.cancelada)}` : ""}</p>
          {g.motivoCancelacion === "04" && <p>Una de sus ventas se facturó a nombre de un paciente, así que se volvió a hacer con las demás.</p>}
          {g.reexpedida && (
            <p>
              La reemplaza la{" "}
              <Link href={`/app/facturas/globales/${g.reexpedida.id}`} className="font-semibold underline">
                global {g.reexpedida.serie}-{g.reexpedida.folio}
              </Link>
              .
            </p>
          )}
        </div>
      )}
      {g.reemplaza && (
        <Aviso>
          Reemplaza a la{" "}
          <Link href={`/app/facturas/globales/${g.reemplaza.id}`} className="font-semibold text-verde underline">
            global {g.reemplaza.serie}-{g.reemplaza.folio}
          </Link>
          , que se canceló porque una venta se facturó a nombre de un paciente.
        </Aviso>
      )}
      {g.estado === "ABIERTA" && (
        <Tarjeta className="space-y-3">
          {g.error ? (
            <Aviso tipo="error" titulo="No se pudo timbrar">
              {g.error}
            </Aviso>
          ) : (
            <p className="text-sm text-gris">Se timbra sola a más tardar el {conPunto(fechaConHora(plazoGlobal(g)))}</p>
          )}
          <BotonTimbrarGlobales id={g.id} />
        </Tarjeta>
      )}

      {timbrada && g.uuid && (
        <Tarjeta className="space-y-3">
          <p className="text-sm text-gris">
            {esDePrueba(g) ? "Es de prueba (simulador): no tiene validez fiscal. " : ""}
            Esta factura no se le manda a nadie: es para ti y para quien lleva tu contabilidad.
          </p>
          <div className="flex flex-wrap gap-2">
            <BotonA href={`/app/facturas/globales/${g.id}/pdf?ver=1`} target="_blank" rel="noopener" variante="secundario">
              Ver PDF
            </BotonA>
            <BotonA href={`/app/facturas/globales/${g.id}/xml`} download variante="secundario">
              Descargar XML
            </BotonA>
          </div>
          <p className="break-all text-xs text-gris">Folio fiscal: {g.uuid}</p>
        </Tarjeta>
      )}

      <Tarjeta className="space-y-4">
        <div className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-gris">Para</p>
            <p className="font-semibold">PUBLICO EN GENERAL</p>
            <p className="text-gris">XAXX010101000 · sin efectos fiscales</p>
          </div>
          <div>
            <p className="text-gris">Pago</p>
            <p>Pagada · {forma} (la forma con la que más se cobró)</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-gris">
              <tr className="border-b border-linea">
                <th className="py-2 pr-3 font-medium">Venta</th>
                <th className="py-2 pr-3 font-medium">Fecha</th>
                <th className="py-2 pr-3 font-medium">IVA</th>
                <th className="py-2 text-right font-medium">Importe sin IVA</th>
              </tr>
            </thead>
            <tbody>
              {comprobante.renglones.map((r, i) => {
                const v = porTicket.get(r.noIdentificacion ?? "");
                return (
                  <tr key={`${r.noIdentificacion}-${i}`} className="border-b border-linea last:border-0">
                    <td className="py-2 pr-3">
                      {v ? (
                        <Link href={`/app/facturas/${v.id}`} className="text-verde hover:underline">
                          Ticket {r.noIdentificacion}
                        </Link>
                      ) : (
                        `Ticket ${r.noIdentificacion}`
                      )}
                      {v && v.estado !== "VENTA_PUBLICO" && <span className="block text-xs text-gris">Después se facturó a nombre de un paciente</span>}
                    </td>
                    <td className="py-2 pr-3">{v ? fechaCorta(v.creado) : "—"}</td>
                    <td className="py-2 pr-3">{r.tratamiento === "EXENTO" ? "Exento" : ETIQUETA_TRATAMIENTO[r.tratamiento]}</td>
                    <td className="py-2 text-right">{pesos(r.importe)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {timbrada && (
          <dl className="ml-auto max-w-xs space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-gris">Subtotal</dt>
              <dd>{pesos(g.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gris">IVA</dt>
              <dd>{pesos(g.ivaTrasladado)}</dd>
            </div>
            <div className="flex justify-between border-t border-linea pt-1 text-base font-semibold">
              <dt>Total</dt>
              <dd>{pesos(g.total)}</dd>
            </div>
          </dl>
        )}
      </Tarjeta>
    </div>
  );
}
