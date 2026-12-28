import type { Metadata } from "next";
import Link from "next/link";
import { Logotipo } from "@/components/marca";
import { BotonA, Tarjeta } from "@/components/ui";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import { deduciblesDePaciente } from "@/lib/resumen/datos";
import { buscarEnvioDeducibles } from "@/lib/resumen/envios";
import { ETIQUETA_DEDUCIBLE, NOMBRE_FORMA } from "@/lib/resumen/pdf-deducibles";

// Página del paciente con sus facturas deducibles del año, sin cuenta. El token va en la dirección:
// que no se indexe ni viaje como «referer» a otros sitios.
export const metadata: Metadata = {
  title: "Tus facturas deducibles",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function DeduciblesDelPaciente({ params }: PageProps<"/d/[token]">) {
  const { token } = await params;
  const { estado, envio } = await buscarEnvioDeducibles(token);
  const datos = estado === "vigente" && envio ? await deduciblesDePaciente(db, envio.profesionalId, envio.pacienteId, envio.anio) : null;
  const lista = datos?.lista.filter((d) => d.estado !== "OTRO_USO") ?? [];

  return (
    <div className="flex min-h-full flex-1 flex-col items-center px-4 py-8">
      <Logotipo className="mb-6 text-2xl" />
      <main className="w-full max-w-lg space-y-5">
        {!datos || !envio ? (
          <Tarjeta className="space-y-2 text-center">
            <h1 className="text-xl font-semibold">{estado === "vencido" ? "Este link ya venció" : "Este link no existe"}</h1>
            <p className="text-gris">
              {estado === "vencido" && envio
                ? `Pídele a ${envio.profesional.nombre} que te mande tu lista otra vez.`
                : "Revisa que lo hayas copiado completo o pide uno nuevo a quien te lo mandó."}
            </p>
          </Tarjeta>
        ) : (
          <>
            <div>
              <h1 className="text-2xl font-semibold">Tus facturas deducibles de {envio.anio}</h1>
              <p className="text-gris">
                De {envio.profesional.nombre}, para tu declaración anual. Descarga todo y guárdalo: el XML es el que vale ante el SAT.
              </p>
            </div>
            <Tarjeta className="space-y-4">
              <div className="rounded-xl bg-menta p-4">
                <p className="text-sm text-gris">Puedes deducir</p>
                <p className="font-marca text-3xl font-semibold tabular-nums text-verde">{pesos(datos.totales.deducible)}</p>
                {(datos.totales.revisar > 0 || datos.totales.noDeducible > 0) && (
                  <p className="mt-1 text-sm text-gris">
                    {datos.totales.revisar > 0 ? `${pesos(datos.totales.revisar)} por revisar. ` : ""}
                    {datos.totales.noDeducible > 0 ? `${pesos(datos.totales.noDeducible)} no deducible.` : ""}
                  </p>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <BotonA href={`/d/${token}/zip`} download>
                  Descargar todo (ZIP)
                </BotonA>
                <BotonA href={`/d/${token}/pdf`} download variante="secundario">
                  Descargar resumen (PDF)
                </BotonA>
              </div>
              <ul className="divide-y divide-linea border-t border-linea text-sm">
                {lista.map((d) => (
                  <li key={d.facturaId} className="space-y-0.5 py-3">
                    <div className="flex justify-between gap-3">
                      <span className="font-medium">
                        {d.folio} <span className="font-normal text-gris">· {fechaCorta(d.fechaPago)}</span>
                      </span>
                      <span className="tabular-nums">{pesos(d.montoDeducible + d.montoNoDeducible)}</span>
                    </div>
                    <p className="truncate text-gris">{d.descripcion}</p>
                    <p>
                      {ETIQUETA_DEDUCIBLE[d.estado]} · {d.formas.map((f) => NOMBRE_FORMA[f] ?? f).join(", ")}
                    </p>
                    {d.motivos.map((m) => (
                      <p key={m} className="text-gris">
                        {m}
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-gris">
                En tu declaración, el SAT aplica el tope anual de deducciones personales. Esta lista es informativa. El link funciona hasta el {fechaCorta(envio.vence)}.
              </p>
            </Tarjeta>
          </>
        )}
        <p className="text-center text-sm text-gris">
          Hecho con{" "}
          <Link href="/" className="font-marca font-semibold text-tinta">
            fi<span className="text-verde">ss</span>a
          </Link>
        </p>
      </main>
    </div>
  );
}
