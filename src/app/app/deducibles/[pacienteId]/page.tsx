import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BotonA, Etiqueta, Tarjeta, Volver } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import { deduciblesDePaciente } from "@/lib/resumen/datos";
import { anioPorOmision, aniosDisponibles, type Deducible } from "@/lib/resumen/deducibles";
import { enlaceDeducibles, whatsappDeducibles } from "@/lib/resumen/envios";
import { ETIQUETA_DEDUCIBLE, NOMBRE_FORMA } from "@/lib/resumen/pdf-deducibles";
import { CopiarLink } from "../../pacientes/formularios";
import { BotonRenovarEnlace, FormularioCorreoDeducibles } from "../formularios";

export const metadata: Metadata = { title: "Deducibles del paciente" };

const TONO = { DEDUCIBLE: "verde", REVISAR: "ambar", NO_DEDUCIBLE: "gris", OTRO_USO: "gris" } as const;

export default async function DeduciblesDelPaciente({ params, searchParams }: PageProps<"/app/deducibles/[pacienteId]">) {
  const { profesional } = await requerirProfesional("pacientes");
  const { pacienteId } = await params;
  const parametros = await searchParams;
  const ahora = new Date();
  const anios = aniosDisponibles(ahora);
  const anio = anios.includes(Number(parametros.anio)) ? Number(parametros.anio) : anioPorOmision(ahora);
  const paciente = await db.paciente.findFirst({
    where: { id: pacienteId, profesionalId: profesional.id },
    select: { id: true, nombre: true, rfc: true, email: true, telefono: true, deducibles: { where: { anio }, select: { correoEnviado: true, correoEnviadoA: true } } },
  });
  if (!paciente) notFound();
  const { lista, totales } = await deduciblesDePaciente(db, profesional.id, paciente.id, anio);
  const deUso = lista.filter((d) => d.estado !== "OTRO_USO");
  const otras = lista.filter((d) => d.estado === "OTRO_USO");
  const enlace = deUso.length ? await enlaceDeducibles(profesional.id, paciente.id, anio) : null;
  const envio = paciente.deducibles[0];
  const descarga = (tipo: "pdf" | "zip") => `/app/deducibles/descargar?paciente=${paciente.id}&anio=${anio}&tipo=${tipo}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Volver href={`/app/deducibles?anio=${anio}`}>Deducibles de {anio}</Volver>
          <h1 className="titulo-pagina">{paciente.nombre}</h1>
          <p className="text-gris">
            {paciente.rfc ? `RFC ${paciente.rfc} · ` : ""}Facturas de {anio} para su declaración anual
          </p>
        </div>
        <nav aria-label="Año" className="flex gap-2 text-sm">
          {anios.map((a) => (
            <Link
              key={a}
              href={`/app/deducibles/${paciente.id}?anio=${a}`}
              aria-current={a === anio ? "page" : undefined}
              className={`rounded-xl border px-3 py-2 ${a === anio ? "border-verde bg-menta font-semibold text-verde" : "border-linea bg-white hover:border-verde"}`}
            >
              {a}
            </Link>
          ))}
        </nav>
      </div>

      <section aria-label="Totales" className="grid grid-cols-3 gap-3">
        <Dato etiqueta="Deducible" valor={pesos(totales.deducible)} verde />
        <Dato etiqueta="Por revisar" valor={pesos(totales.revisar)} />
        <Dato etiqueta="No deducible" valor={pesos(totales.noDeducible)} />
      </section>

      {deUso.length === 0 ? (
        <Tarjeta>
          <p className="text-gris">En {anio} no tiene facturas pedidas para deducir.</p>
        </Tarjeta>
      ) : (
        <>
          <Tarjeta className="p-0">
            <h2 className="px-5 pt-5 font-semibold">Facturas</h2>
            <Lista filas={deUso} />
          </Tarjeta>

          <Tarjeta className="space-y-4">
            <div>
              <h2 className="font-semibold">Mandársela</h2>
              <p className="text-sm text-gris">
                Le llega el resumen en PDF y un link para descargar el PDF y el XML de cada factura.
                {envio?.correoEnviado ? ` Ya se la mandaste a ${envio.correoEnviadoA} el ${fechaCorta(envio.correoEnviado)}.` : ""}
              </p>
            </div>
            <FormularioCorreoDeducibles pacienteId={paciente.id} anio={anio} correo={paciente.email} />
            {enlace && (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <BotonA
                    href={whatsappDeducibles({ telefono: paciente.telefono, nombre: paciente.nombre, anio, profesional: profesional.nombre, url: enlace.url })}
                    target="_blank"
                    rel="noopener noreferrer"
                    variante="secundario"
                  >
                    Compartir por WhatsApp
                  </BotonA>
                  <span className="text-sm text-gris">
                    {paciente.telefono ? `Se abre el chat con ${paciente.telefono}.` : "Sin celular guardado: eliges el chat en WhatsApp."}
                  </span>
                </div>
                <CopiarLink url={enlace.url} />
                {/* Un <form> no puede ir dentro de un <p>: el navegador lo saca y la página no se hidrata */}
                <div className="text-sm text-gris">
                  El link funciona hasta el {fechaCorta(enlace.vence)} y muestra siempre la lista al día. <BotonRenovarEnlace pacienteId={paciente.id} anio={anio} />
                </div>
              </>
            )}
            <div className="flex flex-wrap gap-2 border-t border-linea pt-4">
              <BotonA href={descarga("pdf")} variante="secundario" download>
                Descargar resumen (PDF)
              </BotonA>
              <BotonA href={descarga("zip")} variante="secundario" download>
                Descargar todo (ZIP)
              </BotonA>
            </div>
          </Tarjeta>
        </>
      )}

      {otras.length > 0 && (
        <Tarjeta className="p-0">
          <div className="px-5 pt-5">
            <h2 className="font-semibold">Otras facturas de {anio}</h2>
            <p className="text-sm text-gris">No se pidieron para deducir (otro uso): no van en su lista.</p>
          </div>
          <Lista filas={otras} />
        </Tarjeta>
      )}
    </div>
  );
}

function Lista({ filas }: { filas: Deducible[] }) {
  return (
    <ul className="mt-3 divide-y divide-linea border-t border-linea">
      {filas.map((d) => (
        <li key={d.facturaId} className="space-y-1 px-5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link href={`/app/facturas/${d.facturaId}`} className="min-w-0 hover:text-verde">
              <span className="font-medium">{d.folio}</span>{" "}
              <span className="text-sm text-gris">
                · pagada el {fechaCorta(d.fechaPago)} · {d.formas.map((f) => NOMBRE_FORMA[f] ?? f).join(", ")}
              </span>
            </Link>
            <span className="flex items-center gap-3">
              <Etiqueta tono={TONO[d.estado]}>{ETIQUETA_DEDUCIBLE[d.estado]}</Etiqueta>
              <span className="font-semibold tabular-nums">{pesos(d.montoDeducible + d.montoNoDeducible)}</span>
            </span>
          </div>
          <p className="truncate text-sm text-gris">{d.descripcion}</p>
          {d.motivos.map((m) => (
            <p key={m} className="text-sm">
              {m}
            </p>
          ))}
        </li>
      ))}
    </ul>
  );
}

function Dato({ etiqueta, valor, verde = false }: { etiqueta: string; valor: string; verde?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 ${verde ? "border-verde bg-menta" : "border-linea bg-white"}`}>
      <p className="text-sm text-gris">{etiqueta}</p>
      <p className={`mt-1 font-marca text-xl font-semibold tabular-nums sm:text-2xl ${verde ? "text-verde" : ""}`}>{valor}</p>
    </div>
  );
}
