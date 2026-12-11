import type { Metadata } from "next";
import Link from "next/link";
import { Logotipo } from "@/components/marca";
import { BotonA, Tarjeta } from "@/components/ui";
import { pesos } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import { buscarDescarga, esDePrueba } from "@/lib/facturacion/entregar";

// Página del paciente para descargar su factura, sin cuenta. El token va en la dirección:
// que no se indexe ni viaje como «referer» a otros sitios.
export const metadata: Metadata = {
  title: "Tu factura",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function DescargaDelPaciente({ params }: PageProps<"/f/[token]">) {
  const { token } = await params;
  const { estado, factura: f } = await buscarDescarga(token);

  return (
    <div className="flex min-h-full flex-1 flex-col items-center px-4 py-8">
      <Logotipo className="mb-6 text-2xl" />
      <main className="w-full max-w-lg space-y-5">
        {estado !== "vigente" || !f ? (
          <Tarjeta className="space-y-2 text-center">
            <h1 className="text-xl font-semibold">{estado === "vencido" ? "Este link ya venció" : "Este link no existe"}</h1>
            <p className="text-gris">
              {estado === "vencido"
                ? `Pídele a ${f?.profesional.nombre} que te mande tu factura otra vez.`
                : "Revisa que lo hayas copiado completo o pide uno nuevo a quien te lo mandó."}
            </p>
          </Tarjeta>
        ) : (
          <>
            <div>
              <h1 className="text-2xl font-semibold">Tu factura</h1>
              <p className="text-gris">De {f.profesional.nombre}. Descarga los dos archivos y guárdalos.</p>
            </div>
            <Tarjeta className="space-y-4">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-gris">Factura</dt>
                  <dd className="font-semibold">
                    {f.serie}-{f.folio}
                  </dd>
                </div>
                <div>
                  <dt className="text-gris">Total</dt>
                  <dd className="font-semibold">{pesos(f.total)}</dd>
                </div>
                <div>
                  <dt className="text-gris">A nombre de</dt>
                  <dd>{f.receptorNombre}</dd>
                </div>
                <div>
                  <dt className="text-gris">Fecha</dt>
                  <dd>{f.timbrada ? fechaCorta(f.timbrada) : ""}</dd>
                </div>
              </dl>
              {f.estado === "CANCELADA" && (
                <p className="rounded-lg bg-ambar-claro px-3 py-2 text-sm">Esta factura fue cancelada.</p>
              )}
              {esDePrueba(f) && (
                <p className="rounded-lg bg-ambar-claro px-3 py-2 text-sm">Es una factura de prueba: no tiene validez fiscal.</p>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                <BotonA href={`/f/${token}/pdf`} download>
                  Descargar PDF
                </BotonA>
                <BotonA href={`/f/${token}/xml`} download variante="secundario">
                  Descargar XML
                </BotonA>
              </div>
              <p className="text-sm text-gris">
                El PDF es para verla e imprimirla; el XML es el archivo que vale ante el SAT. Este link funciona hasta el{" "}
                {f.descargaVence ? fechaCorta(f.descargaVence) : ""}.
              </p>
            </Tarjeta>
          </>
        )}
        <p className="text-center text-sm text-gris">
          Factura hecha con{" "}
          <Link href="/" className="font-marca font-semibold text-tinta">
            fi<span className="text-verde">ss</span>a
          </Link>
        </p>
      </main>
    </div>
  );
}
