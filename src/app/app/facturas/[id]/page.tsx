import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import catalogos from "../../../../../data/sat/catalogos.json";
import { Aviso, BotonA, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { correoDePrueba } from "@/lib/correo";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaConHora, fechaCorta } from "@/lib/fechas";
import { enlaceDescarga, esDePrueba, whatsappFactura } from "@/lib/facturacion/entregar";
import { ETIQUETA_TRATAMIENTO } from "@/lib/fiscal/iva";
import type { Aviso as AvisoMotor } from "@/lib/fiscal/motor";
import { datosCompletos, nombreRegimen, nombreUso } from "@/lib/pacientes/datos";
import { enlaceWhatsApp, urlDelLink, VIGENCIA_PREDETERMINADA, VIGENCIAS } from "@/lib/pacientes/links";
import { BotonCancelarLink, CopiarLink, FormularioCrearLink } from "../../pacientes/formularios";
import { ESTADO_FACTURA, folioDe } from "../etiquetas";
import { BotonDescartar, BotonRenovarDescarga, BotonTimbrar, FormularioCorreo } from "./acciones-ui";

export const metadata: Metadata = { title: "Factura" };

const ESTILO_AVISO = {
  bloqueo: "border-error/30 bg-error-claro text-error",
  aviso: "border-ambar bg-ambar-claro text-tinta",
  info: "border-linea bg-hueso text-gris",
} as const;

export default async function DetalleFactura({ params, searchParams }: PageProps<"/app/facturas/[id]">) {
  const { profesional } = await requerirProfesional("facturar");
  const { id } = await params;
  const parametros = await searchParams;
  const ahora = new Date();
  const f = await db.factura.findFirst({
    where: { id, profesionalId: profesional.id },
    include: {
      consultorio: true,
      paciente: { include: { links: { where: { estado: "PENDIENTE", vence: { gt: ahora } }, orderBy: { creado: "desc" }, take: 1 } } },
      renglones: { orderBy: { orden: "asc" } },
    },
  });
  if (!f) notFound();

  const estado = ESTADO_FACTURA[f.estado];
  const avisos = (f.avisos as AvisoMotor[]).filter((a) => a.nivel !== "bloqueo");
  const formaPago = catalogos.formasPago.find((x) => x.clave === f.formaPago)?.descripcion;
  const esperaDatos = f.estado === "BORRADOR" && f.paciente && !datosCompletos(f.paciente);
  const link = esperaDatos ? f.paciente?.links[0] : undefined;
  const url = link ? await urlDelLink(link.tokenCifrado) : null;
  const descarga = f.estado === "TIMBRADA" ? await enlaceDescarga(f.id) : null;
  const folio = `${f.serie}-${f.folio}`;
  const receptor =
    f.estado === "BORRADOR"
      ? { nombre: f.paciente?.nombre, rfc: f.paciente?.rfc, regimen: f.paciente?.regimenFiscal, cp: f.paciente?.codigoPostal }
      : { nombre: f.receptorNombre, rfc: f.receptorRfc, regimen: f.receptorRegimen, cp: f.receptorCp };

  return (
    <div className="space-y-6">
      <div>
        <Link href="/app/facturas" className="text-sm text-verde hover:underline">
          ← Facturas
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{folioDe(f)}</h1>
          <Etiqueta tono={estado.tono}>{estado.texto}</Etiqueta>
        </div>
        <p className="text-sm text-gris">
          {f.timbrada ? `Timbrada el ${fechaConHora(f.timbrada)}` : `Hecha el ${fechaConHora(f.creado)}`} · {f.consultorio.nombre}
        </p>
      </div>

      {parametros.nueva && f.estado === "TIMBRADA" && (
        <Aviso titulo="¡Factura timbrada!">
          {f.correoEnviadoA ? `Ya se la mandamos por correo a ${f.correoEnviadoA}.` : "Compártela con tu paciente aquí abajo."}
        </Aviso>
      )}
      {parametros.nueva && f.estado === "VENTA_PUBLICO" && <Aviso>Venta registrada. Se incluirá en tu factura global.</Aviso>}
      {f.estado === "BORRADOR" && f.error && !esperaDatos && (
        <Aviso tipo="error" titulo="No se pudo timbrar">
          {f.error}
        </Aviso>
      )}

      {esperaDatos && (
        <Tarjeta className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Esperando los datos de {f.paciente?.nombre}</h2>
            <p className="text-sm text-gris">Cuando llene sus datos con el link, esta factura se timbra sola.</p>
          </div>
          {link && url ? (
            <div className="space-y-3">
              {parametros.link === "nuevo" && <Aviso>Factura guardada. Compártele el link.</Aviso>}
              <CopiarLink url={url} />
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={enlaceWhatsApp({ telefono: f.paciente!.telefono, nombre: f.paciente!.nombre, url, vence: link.vence })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-xl bg-verde px-4 py-2.5 text-sm font-semibold text-white hover:bg-verde-oscuro"
                >
                  Compartir por WhatsApp
                </a>
                <span className="text-sm text-gris">Vence el {fechaCorta(link.vence)}.</span>
                <BotonCancelarLink linkId={link.id} />
              </div>
            </div>
          ) : (
            <FormularioCrearLink pacienteId={f.paciente!.id} vigencias={VIGENCIAS} predeterminada={VIGENCIA_PREDETERMINADA} texto="Crear link" />
          )}
        </Tarjeta>
      )}

      {f.estado === "TIMBRADA" && descarga && (
        <Tarjeta className="space-y-5" aria-label="Entregar la factura">
          <div>
            <h2 className="text-lg font-semibold">Entregar la factura</h2>
            <p className="text-sm text-gris">
              {esDePrueba(f) ? "Es de prueba (simulador): el PDF lo dice y no tiene validez fiscal. " : ""}
              El PDF es para verla; el XML es el que vale ante el SAT. Tu paciente necesita los dos.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <BotonA href={`/app/facturas/${f.id}/pdf?ver=1`} target="_blank" rel="noopener" variante="secundario">
              Ver PDF
            </BotonA>
            <BotonA href={`/app/facturas/${f.id}/pdf`} download variante="secundario">
              Descargar PDF
            </BotonA>
            <BotonA href={`/app/facturas/${f.id}/xml`} download variante="secundario">
              Descargar XML
            </BotonA>
          </div>

          <div className="space-y-3 border-t border-linea pt-4">
            <h3 className="font-semibold">Por WhatsApp o con un link</h3>
            <div className="flex flex-wrap items-center gap-3">
              <BotonA
                href={whatsappFactura({ telefono: f.paciente?.telefono ?? null, nombre: f.receptorNombre ?? "", folio, total: Number(f.total), url: descarga.url })}
                target="_blank"
                rel="noopener noreferrer"
              >
                Compartir por WhatsApp
              </BotonA>
              <span className="text-sm text-gris">
                {f.paciente?.telefono ? `Se abre el chat con ${f.paciente.telefono}.` : "Sin celular guardado: eliges el chat en WhatsApp."}
              </span>
            </div>
            <CopiarLink url={descarga.url} />
            <div className="text-sm text-gris">
              Con este link tu paciente descarga el PDF y el XML sin cuenta. Funciona hasta el {fechaCorta(descarga.vence)}.{" "}
              <BotonRenovarDescarga id={f.id} />
            </div>
          </div>

          <div className="space-y-2 border-t border-linea pt-4">
            <h3 className="font-semibold">Por correo</h3>
            {f.correoEnviadoA && f.correoEnviado && (
              <p className="text-sm text-gris">
                Se mandó a {f.correoEnviadoA} el {fechaConHora(f.correoEnviado)}
              </p>
            )}
            {f.correoError && !f.correoEnviadoA && <Aviso tipo="error">{f.correoError}</Aviso>}
            <FormularioCorreo id={f.id} correo={f.paciente?.email ?? f.correoEnviadoA ?? null} />
            {correoDePrueba() && (
              <p className="text-xs text-gris">
                En tu computadora los correos no salen a internet: llegan a la bandeja de prueba en{" "}
                <a href="http://localhost:8025" target="_blank" rel="noopener" className="text-verde underline">
                  localhost:8025
                </a>
                .
              </p>
            )}
          </div>
        </Tarjeta>
      )}

      <Tarjeta className="space-y-4">
        <div className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-gris">Para</p>
            <p className="font-semibold">{receptor.nombre ?? "—"}</p>
            {receptor.rfc && (
              <p className="text-gris">
                {receptor.rfc} · CP {receptor.cp}
                <br />
                {nombreRegimen(receptor.regimen ?? null)}
              </p>
            )}
          </div>
          <div>
            <p className="text-gris">Pago y uso</p>
            <p>
              {f.metodoPago === "PPD" ? "Pago pendiente (en parcialidades o diferido)" : `Pagada · ${formaPago}`}
              {f.usoCfdi && (
                <>
                  <br />
                  {nombreUso(f.usoCfdi)} ({f.usoCfdi})
                </>
              )}
            </p>
            {f.uuid && <p className="mt-1 break-all text-xs text-gris">Folio fiscal: {f.uuid}</p>}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-gris">
              <tr className="border-b border-linea">
                <th className="py-2 pr-3 font-medium">Concepto</th>
                <th className="py-2 pr-3 text-right font-medium">Cantidad</th>
                <th className="py-2 pr-3 text-right font-medium">Precio sin IVA</th>
                <th className="py-2 pr-3 font-medium">IVA</th>
                <th className="py-2 text-right font-medium">Importe</th>
              </tr>
            </thead>
            <tbody>
              {f.renglones.map((r) => (
                <tr key={r.id} className="border-b border-linea last:border-0">
                  <td className="py-2 pr-3">
                    {r.descripcion}
                    <span className="block text-xs text-gris">
                      Clave {r.claveSat} · {r.unidad}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-right">{Number(r.cantidad)}</td>
                  <td className="py-2 pr-3 text-right">{pesos(Number(r.valorUnitario))}</td>
                  <td className="py-2 pr-3">{r.tratamientoIva === "EXENTO" ? "Exento" : ETIQUETA_TRATAMIENTO[r.tratamientoIva]}</td>
                  <td className="py-2 text-right">{pesos(Number(r.importe))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="ml-auto max-w-xs space-y-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-gris">Subtotal</dt>
            <dd>{pesos(f.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-gris">IVA</dt>
            <dd>{pesos(f.ivaTrasladado)}</dd>
          </div>
          {Number(f.isrRetenido) > 0 && (
            <div className="flex justify-between">
              <dt className="text-gris">Retención de ISR</dt>
              <dd>−{pesos(f.isrRetenido)}</dd>
            </div>
          )}
          {Number(f.ivaRetenido) > 0 && (
            <div className="flex justify-between">
              <dt className="text-gris">Retención de IVA</dt>
              <dd>−{pesos(f.ivaRetenido)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t border-linea pt-1 text-base font-semibold">
            <dt>Total</dt>
            <dd>{pesos(f.total)}</dd>
          </div>
        </dl>
      </Tarjeta>

      {avisos.length > 0 && (
        <Tarjeta className="space-y-2">
          <h2 className="font-semibold">Avisos</h2>
          <ul className="space-y-2">
            {avisos.map((a) => (
              <li key={`${a.regla}-${a.texto}`} className={`rounded-lg border px-3 py-2 text-sm ${ESTILO_AVISO[a.nivel]}`}>
                {a.regla === "por-verificar" && <strong>Por verificar: </strong>}
                {a.texto}
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}

      {f.estado === "BORRADOR" && (
        <div className="flex flex-wrap items-start gap-3">
          {!esperaDatos && <BotonTimbrar id={f.id} />}
          <BotonDescartar id={f.id} />
        </div>
      )}
    </div>
  );
}
