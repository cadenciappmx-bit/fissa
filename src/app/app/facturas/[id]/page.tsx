import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import catalogos from "../../../../../data/sat/catalogos.json";
import { Aviso, BotonA, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { correoDePrueba } from "@/lib/correo";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { conPunto, fechaConHora, fechaCorta } from "@/lib/fechas";
import { enlaceDescarga, esDePrueba, esSimulada, whatsappFactura } from "@/lib/facturacion/entregar";
import { limiteParaCancelar, MOTIVOS_CANCELACION, revisarCancelacion, type MotivoCancelacion } from "@/lib/fiscal/cancelacion";
import { ETIQUETA_TRATAMIENTO } from "@/lib/fiscal/iva";
import { hoyLocal, plazoComplemento, saldoDe } from "@/lib/fiscal/pagos";
import { NOMBRE_PERIODICIDAD, periodoDe, plazoGlobal } from "@/lib/fiscal/periodos";
import { puede } from "@/lib/permisos";
import type { Aviso as AvisoMotor } from "@/lib/fiscal/motor";
import { datosCompletos, nombreRegimen, nombreUso } from "@/lib/pacientes/datos";
import { enlaceWhatsApp, urlDelLink, VIGENCIA_PREDETERMINADA, VIGENCIAS } from "@/lib/pacientes/links";
import { BotonCancelarLink, CopiarLink, FormularioCrearLink } from "../../pacientes/formularios";
import { ESTADO_FACTURA, folioDe } from "../etiquetas";
import { BotonDescartar, BotonRenovarDescarga, BotonTimbrar, FormularioCorreo } from "./acciones-ui";
import { BotonCancelarPago, FormularioCancelar, FormularioCorreoPago, FormularioPago, FormularioVentaAPaciente, SimularRespuesta } from "./casos-ui";

export const metadata: Metadata = { title: "Factura" };

const ESTILO_AVISO = {
  bloqueo: "border-error/30 bg-error-claro text-error",
  aviso: "border-ambar bg-ambar-claro text-tinta",
  info: "border-linea bg-hueso text-gris",
} as const;

export default async function DetalleFactura({ params, searchParams }: PageProps<"/app/facturas/[id]">) {
  const { usuario, profesional } = await requerirProfesional("facturar");
  const { id } = await params;
  const parametros = await searchParams;
  const ahora = new Date();
  const f = await db.factura.findFirst({
    where: { id, profesionalId: profesional.id },
    include: {
      consultorio: true,
      paciente: { include: { links: { where: { estado: "PENDIENTE", vence: { gt: ahora } }, orderBy: { creado: "desc" }, take: 1 } } },
      renglones: { orderBy: { orden: "asc" } },
      pagos: { orderBy: [{ parcialidad: "asc" }, { creado: "asc" }] },
      sustituta: { select: { id: true, serie: true, folio: true, estado: true } },
      sustituye: { select: { id: true, serie: true, folio: true, estado: true } },
      facturaGlobal: { select: { id: true, serie: true, folio: true, estado: true, fin: true, error: true } },
      profesional: { select: { periodicidadGlobal: true } },
    },
  });
  if (!f) notFound();
  const puedeCancelar = puede(usuario.rol, "cancelar");
  const puedeConfigurar = puede(usuario.rol, "configuracion");
  const pagos = f.pagos.filter((p) => p.uuidComplemento);
  const saldo = saldoDe(f.total, pagos);
  const revision = revisarCancelacion({ ...f, pagosActivos: pagos.filter((p) => !p.cancelado).length }, ahora);
  const pacientesVenta =
    f.estado === "VENTA_PUBLICO"
      ? (await db.paciente.findMany({ where: { profesionalId: profesional.id }, orderBy: { nombre: "asc" }, take: 2000 })).map((p) => ({
          id: p.id,
          nombre: p.nombre,
          completo: datosCompletos(p),
        }))
      : [];
  const periodo = f.estado === "VENTA_PUBLICO" && !f.facturaGlobal ? periodoDe(f.creado, f.profesional.periodicidadGlobal) : null;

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

      {f.estado === "CANCELADA" && (
        <div role="status" className="rounded-xl border border-error/30 bg-error-claro px-4 py-3 text-sm text-error">
          <p className="font-semibold">Cancelada ante el SAT{f.cancelada ? ` el ${fechaConHora(f.cancelada)}` : ""}</p>
          {f.motivoCancelacion && (
            <p>Motivo: {MOTIVOS_CANCELACION[f.motivoCancelacion as MotivoCancelacion] ?? f.motivoCancelacion}.</p>
          )}
          {f.sustituta && f.sustituta.estado !== "BORRADOR" && (
            <p>
              La sustituye la{" "}
              <Link href={`/app/facturas/${f.sustituta.id}`} className="font-semibold underline">
                factura {f.sustituta.serie}-{f.sustituta.folio}
              </Link>
              .
            </p>
          )}
          <p className="mt-2 flex flex-wrap gap-4">
            <a href={`/app/facturas/${f.id}/pdf?ver=1`} target="_blank" rel="noopener" className="font-semibold underline">
              Ver PDF
            </a>
            <a href={`/app/facturas/${f.id}/xml`} download className="font-semibold underline">
              Descargar XML
            </a>
          </p>
        </div>
      )}
      {f.estado === "BORRADOR" && f.deVentaPublico && (
        <Aviso>Era una venta al público. Si la descartas, vuelve a quedar como venta al público para la factura global.</Aviso>
      )}
      {f.sustituye && (
        <Aviso>
          Esta factura sustituye a la{" "}
          <Link href={`/app/facturas/${f.sustituye.id}`} className="font-semibold text-verde underline">
            {f.sustituye.serie}-{f.sustituye.folio}
          </Link>
          {f.sustituye.estado === "CANCELADA" ? ", que ya está cancelada." : f.estado === "TIMBRADA" ? ", que se está cancelando." : "; al timbrarla, se cancela la original."}
        </Aviso>
      )}
      {f.estado === "TIMBRADA" && f.cancelacionSolicitada && (
        <section className="space-y-3 rounded-2xl border border-ambar bg-ambar-claro p-5" aria-label="Cancelación pendiente">
          <div>
            <h2 className="font-semibold">Cancelación pendiente</h2>
            <p className="text-sm">
              La pediste el {conPunto(fechaConHora(f.cancelacionSolicitada))} Como es de más de $1,000, tu paciente tiene que aceptarla en su
              buzón tributario. Si no contesta en 3 días hábiles, el SAT la cancela sola.
            </p>
          </div>
          {esSimulada(f) && puedeCancelar && (
            <div className="space-y-2">
              <p className="text-xs text-gris">Factura del simulador: haz tú las veces del paciente.</p>
              <SimularRespuesta id={f.id} />
            </div>
          )}
        </section>
      )}
      {f.estado === "TIMBRADA" && f.cancelacionError && !f.cancelacionSolicitada && (
        <Aviso tipo="error" titulo="No se canceló">
          {f.cancelacionError}
        </Aviso>
      )}
      {f.estado === "TIMBRADA" && f.sustituta?.estado === "BORRADOR" && (
        <Aviso tipo="aviso">
          Empezaste a rehacer esta factura y quedó en borrador.{" "}
          <Link href={`/app/facturas/${f.sustituta.id}`} className="font-semibold text-verde underline">
            Ver el borrador
          </Link>
        </Aviso>
      )}

      {f.estado === "VENTA_PUBLICO" && (
        <Tarjeta className="space-y-4" aria-label="Factura global">
          <div>
            <h2 className="text-lg font-semibold">Factura global</h2>
            {f.facturaGlobal?.estado === "TIMBRADA" ? (
              <p className="text-sm text-gris">
                Va en la{" "}
                <Link href={`/app/facturas/globales/${f.facturaGlobal.id}`} className="font-semibold text-verde underline">
                  factura global {f.facturaGlobal.serie}-{f.facturaGlobal.folio}
                </Link>
                .
              </p>
            ) : f.facturaGlobal ? (
              <p className="text-sm text-gris">
                Su{" "}
                <Link href={`/app/facturas/globales/${f.facturaGlobal.id}`} className="font-semibold text-verde underline">
                  factura global
                </Link>{" "}
                {f.facturaGlobal.error ? "no se pudo timbrar; ábrela para ver qué pasó." : `se timbra a más tardar el ${conPunto(fechaConHora(plazoGlobal(f.facturaGlobal)))}`}
              </p>
            ) : (
              periodo && (
                <p className="text-sm text-gris">
                  Entra en tu global {NOMBRE_PERIODICIDAD[f.profesional.periodicidadGlobal].toLowerCase()} del {periodo.nombre}, que se timbra sola
                  al cierre (a más tardar el {fechaConHora(plazoGlobal(periodo))}).
                </p>
              )
            )}
          </div>
          <div className="space-y-2 border-t border-linea pt-4">
            <h3 className="font-semibold">¿Al final sí quiere factura?</h3>
            <p className="text-sm text-gris">
              {f.facturaGlobal?.estado === "TIMBRADA"
                ? "Se la facturas a su nombre y Fissa vuelve a hacer la factura global sin esta venta (así lo pide el SAT: cancela la global con motivo 04 y la expide de nuevo)."
                : "Se la facturas a su nombre y ya no entra en la factura global."}
            </p>
            <FormularioVentaAPaciente id={f.id} pacientes={pacientesVenta} />
          </div>
        </Tarjeta>
      )}
      {f.estado === "BORRADOR" && f.error && !esperaDatos && (
        <Aviso tipo="error" titulo="No se pudo timbrar">
          {f.error}
          {f.paciente && /receptor|paciente/i.test(f.error) && (
            <>
              {" "}
              <Link href={`/app/pacientes/${f.paciente.id}`} className="font-semibold underline">
                Corregir los datos de {f.paciente.nombre}
              </Link>{" "}
              y vuelve a timbrar.
            </>
          )}
          {/conectada al servicio de timbrado/.test(f.error) && puedeConfigurar && (
            <>
              {" "}
              <Link href="/app/alta/datos-fiscales" className="font-semibold underline">
                Subir mis sellos
              </Link>
            </>
          )}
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
              {esDePrueba(f) ? "Es de prueba: el PDF lo dice y no tiene validez fiscal. " : ""}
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

      {f.metodoPago === "PPD" && (f.estado === "TIMBRADA" || f.estado === "CANCELADA") && (
        <Tarjeta className="space-y-4" aria-label="Pagos">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">Pagos</h2>
            <p className="text-sm">
              Pagado {pesos(saldo.pagado)} de {pesos(saldo.total)} ·{" "}
              <strong className={saldo.saldo > 0 ? "text-tinta" : "text-verde"}>
                {saldo.saldo > 0 ? `Falta ${pesos(saldo.saldo)}` : "Liquidada"}
              </strong>
            </p>
          </div>
          {pagos.length > 0 && (
            <ul className="divide-y divide-linea rounded-xl border border-linea">
              {pagos.map((p) => {
                const forma = catalogos.formasPago.find((x) => x.clave === p.formaPago)?.descripcion;
                const tarde = p.timbrado && p.timbrado >= plazoComplemento(p.fecha);
                return (
                  <li key={p.id} className="space-y-2 px-4 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p>
                        <strong>{pesos(p.monto)}</strong> · {fechaCorta(p.fecha)} · {forma}
                        <span className="block text-xs text-gris">
                          Comprobante {p.serie}-{p.folio} · parcialidad {p.parcialidad} · quedó {pesos(p.saldoInsoluto)}
                          {p.correoEnviadoA ? ` · enviado a ${p.correoEnviadoA}` : ""}
                        </span>
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        {p.cancelado ? (
                          <Etiqueta>Cancelado</Etiqueta>
                        ) : (
                          <>
                            <a href={`/app/facturas/${f.id}/pagos/${p.id}/pdf?ver=1`} target="_blank" rel="noopener" className="text-verde hover:underline">
                              PDF
                            </a>
                            <a href={`/app/facturas/${f.id}/pagos/${p.id}/xml`} download className="text-verde hover:underline">
                              XML
                            </a>
                            {puedeCancelar && <BotonCancelarPago pagoId={p.id} folio={`${p.serie}-${p.folio}`} />}
                          </>
                        )}
                      </div>
                    </div>
                    {tarde && !p.cancelado && (
                      <p className="text-xs text-gris">Se timbró después del día 5 del mes siguiente al pago: la próxima vez regístralo antes.</p>
                    )}
                    {!p.cancelado && !p.correoEnviadoA && (
                      <details>
                        <summary className="cursor-pointer text-xs text-verde">Mandar por correo</summary>
                        <div className="pt-2">
                          <FormularioCorreoPago pagoId={p.id} correo={f.paciente?.email ?? null} />
                        </div>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {f.estado === "TIMBRADA" && saldo.saldo > 0 && !f.cancelacionSolicitada && (
            <div className="space-y-2 border-t border-linea pt-4">
              <h3 className="font-semibold">Registrar un pago</h3>
              <p className="text-sm text-gris">
                Al registrarlo se timbra el comprobante de pago que pide el SAT (a más tardar el día 5 del mes siguiente).
              </p>
              <FormularioPago id={f.id} saldo={saldo.saldo} hoy={hoyLocal(ahora)} correo={f.paciente?.email ?? null} />
            </div>
          )}
        </Tarjeta>
      )}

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

      {f.estado === "TIMBRADA" && puedeCancelar && !f.cancelacionSolicitada && (
        <details className="group rounded-2xl border border-linea bg-white">
          <summary className="cursor-pointer list-none px-5 py-4 font-semibold text-error">Cancelar esta factura</summary>
          <div className="space-y-3 border-t border-linea px-5 py-4">
            {revision.ok ? (
              <FormularioCancelar id={f.id} folio={folio} limite={fechaCorta(new Date(limiteParaCancelar(f.timbrada!).getTime() - 86_400_000))} />
            ) : (
              <p className="text-sm text-gris">{revision.razon}</p>
            )}
          </div>
        </details>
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
