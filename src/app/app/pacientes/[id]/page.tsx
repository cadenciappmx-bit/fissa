import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Aviso, BotonLink, Etiqueta, Tarjeta, Volver } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { fechaConHora, fechaCorta } from "@/lib/fechas";
import { datosCompletos, nombreRegimen, nombreUso, regimenesPara, usosPara } from "@/lib/pacientes/datos";
import { enlaceWhatsApp, urlDelLink, VIGENCIA_PREDETERMINADA, VIGENCIAS } from "@/lib/pacientes/links";
import { BotonBorrarPaciente, BotonCancelarLink, CopiarLink, FormularioCrearLink, FormularioPaciente } from "../formularios";

export const metadata: Metadata = { title: "Paciente" };

export default async function Paciente({ params, searchParams }: PageProps<"/app/pacientes/[id]">) {
  const { profesional } = await requerirProfesional("pacientes");
  const { id } = await params;
  const parametros = await searchParams;
  const ahora = new Date();
  const paciente = await db.paciente.findFirst({
    where: { id, profesionalId: profesional.id },
    include: {
      links: { where: { estado: "PENDIENTE", vence: { gt: ahora } }, orderBy: { creado: "desc" }, take: 1 },
    },
  });
  if (!paciente) notFound();

  const link = paciente.links[0];
  const url = link ? await urlDelLink(link.tokenCifrado) : null;
  const qr = url
    ? await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#15201C", light: "#FFFFFF" } })
    : null;
  const completo = datosCompletos(paciente);

  return (
    <div className="space-y-6">
      <div>
        <Volver href="/app/pacientes">Pacientes</Volver>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="titulo-pagina">{paciente.nombre}</h1>
          {completo ? <Etiqueta tono="verde">Listo para facturar</Etiqueta> : <Etiqueta tono="ambar">Faltan datos</Etiqueta>}
          <BotonLink href={`/app/deducibles/${paciente.id}`} variante="secundario" className="ml-auto">
            Deducibles
          </BotonLink>
          <BotonLink href={`/app/facturar?paciente=${paciente.id}`}>Facturarle</BotonLink>
        </div>
        {completo && (
          <p className="text-sm text-gris">
            {paciente.rfc} · {nombreRegimen(paciente.regimenFiscal)} · CP {paciente.codigoPostal} · {nombreUso(paciente.usoCfdi)}
          </p>
        )}
        {paciente.confirmado && (
          <p className="mt-1 text-sm text-verde">
            Confirmó sus datos el {fechaConHora(paciente.confirmado)}
            {paciente.desdeConstancia ? ", leídos de su constancia." : "."}
          </p>
        )}
        {!paciente.confirmado && paciente.desdeConstancia && <p className="mt-1 text-sm text-verde">Datos leídos de su constancia de situación fiscal.</p>}
      </div>

      {parametros.guardado && <Aviso>Paciente guardado.</Aviso>}

      <Tarjeta className="space-y-4">
        <div>
          <h2 className="titulo-seccion">Link para el paciente</h2>
          <p className="text-sm text-gris">
            Lo abre en su celular, sube su constancia o escribe sus datos, y llegan aquí. Sirve una sola vez.
          </p>
        </div>
        {link && url && qr ? (
          <>
            {parametros.link === "nuevo" && <Aviso>Link listo. Compártelo por WhatsApp o que escanee el código.</Aviso>}
            <div className="flex flex-col gap-5 sm:flex-row">
              <div className="flex-1 space-y-3">
                <CopiarLink url={url} />
                <a
                  href={enlaceWhatsApp({ telefono: paciente.telefono, nombre: paciente.nombre, url, vence: link.vence })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-verde px-4 py-2.5 text-sm font-semibold text-white hover:bg-verde-oscuro"
                >
                  Compartir por WhatsApp
                </a>
                <p className="text-sm text-gris">
                  Vence el {fechaCorta(link.vence)}.{" "}
                  {paciente.telefono ? `Se abre WhatsApp con su número (${paciente.telefono}).` : "Sin celular guardado: eliges el chat en WhatsApp."}
                </p>
                <BotonCancelarLink linkId={link.id} />
              </div>
              <figure className="w-40 shrink-0 self-center text-center sm:self-start">
                <div className="rounded-xl border border-linea bg-white p-2 [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
                <figcaption className="mt-1 text-xs text-gris">Para que lo escanee en el consultorio</figcaption>
              </figure>
            </div>
          </>
        ) : (
          <FormularioCrearLink
            pacienteId={paciente.id}
            vigencias={VIGENCIAS}
            predeterminada={VIGENCIA_PREDETERMINADA}
            texto={completo ? "Pedirle que actualice sus datos" : "Pedirle sus datos"}
          />
        )}
      </Tarjeta>

      <Tarjeta className="space-y-4">
        <h2 className="titulo-seccion">Datos</h2>
        <FormularioPaciente
          id={paciente.id}
          inicial={{
            nombre: paciente.nombre,
            rfc: paciente.rfc ?? "",
            regimenFiscal: paciente.regimenFiscal ?? "",
            codigoPostal: paciente.codigoPostal ?? "",
            usoCfdi: paciente.usoCfdi ?? "",
            email: paciente.email ?? "",
            telefono: paciente.telefono ?? "",
          }}
          regimenes={regimenesPara(null)}
          usos={usosPara(null, null)}
        />
      </Tarjeta>

      <BotonBorrarPaciente id={paciente.id} nombre={paciente.nombre} />
    </div>
  );
}
