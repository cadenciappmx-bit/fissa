import Link from "next/link";
import type { Metadata } from "next";
import { Logotipo } from "@/components/marca";
import { Tarjeta } from "@/components/ui";
import { regimenesPara, usosPara } from "@/lib/pacientes/datos";
import { buscarLink } from "@/lib/pacientes/links";
import { fechaCorta } from "@/lib/fechas";
import { confirmarDatosDelPaciente, leerConstanciaDelPaciente } from "./acciones";
import { FormularioDelPaciente } from "./formulario";

// El token va en la dirección: que no se indexe ni viaje como «referer» a otros sitios.
export const metadata: Metadata = {
  title: "Tus datos para tu factura",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function DatosDelPaciente({ params }: PageProps<"/datos/[token]">) {
  const { token } = await params;
  const { estado, link } = await buscarLink(token);

  return (
    <div className="flex min-h-full flex-1 flex-col items-center px-4 py-8">
      <Logotipo className="mb-6 text-2xl" />
      <main className="w-full max-w-lg space-y-5">
        {estado !== "vigente" || !link ? (
          <Tarjeta className="space-y-2 text-center">
            <h1 className="text-xl font-semibold">
              {estado === "usado" ? "Ya recibimos tus datos" : estado === "vencido" ? "Este link ya venció" : "Este link no existe"}
            </h1>
            <p className="text-gris">
              {estado === "usado"
                ? `${link?.profesional.nombre} ya los tiene para hacer tu factura. Si algo cambió, pídele un link nuevo.`
                : estado === "vencido"
                  ? `Pídele uno nuevo a ${link?.profesional.nombre}.`
                  : "Revisa que lo hayas copiado completo o pide uno nuevo a quien te lo mandó."}
            </p>
          </Tarjeta>
        ) : (
          <>
            <div>
              <h1 className="text-2xl font-semibold">Tus datos para tu factura</h1>
              <p className="text-gris">
                {link.profesional.nombre} te pide tus datos fiscales para hacer la factura de tu consulta. Este link vence el{" "}
                {fechaCorta(link.vence)} y sirve una sola vez.
              </p>
            </div>
            <FormularioDelPaciente
              leer={leerConstanciaDelPaciente.bind(null, token)}
              confirmar={confirmarDatosDelPaciente.bind(null, token)}
              profesional={link.profesional.nombre}
              regimenes={regimenesPara(null)}
              usos={usosPara(null, null)}
            />
            <p className="text-xs leading-relaxed text-gris">
              <strong>Aviso de privacidad.</strong> {link.profesional.nombre} es responsable de tus datos fiscales y los usa
              solo para hacer tus facturas; fissa los guarda por su cuenta y no los comparte con nadie más. Tu constancia se lee
              para llenar los campos y no se guarda.{" "}
              <Link href="/privacidad/pacientes" target="_blank" className="font-semibold text-verde underline">
                Aviso completo
              </Link>
            </p>
          </>
        )}
      </main>
    </div>
  );
}
