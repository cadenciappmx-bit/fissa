import type { Metadata } from "next";
import { Tarjeta, Volver } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { regimenesPara, usosPara } from "@/lib/pacientes/datos";
import { VIGENCIA_PREDETERMINADA, VIGENCIAS } from "@/lib/pacientes/links";
import { FormularioPacienteNuevo } from "./elegir";

export const metadata: Metadata = { title: "Nuevo paciente" };

export default async function NuevoPaciente({ searchParams }: PageProps<"/app/pacientes/nuevo">) {
  await requerirProfesional("pacientes");
  // Los accesos rápidos de Inicio abren directo la opción elegida.
  const modoInicial = (await searchParams).modo === "captura" ? "captura" : "link";
  return (
    <div className="space-y-6">
      <div>
        <Volver href="/app/pacientes">Pacientes</Volver>
        <h1 className="titulo-pagina">Nuevo paciente</h1>
      </div>
      <Tarjeta>
        <FormularioPacienteNuevo
          regimenes={regimenesPara(null)}
          usos={usosPara(null, null)}
          vigencias={VIGENCIAS}
          predeterminada={VIGENCIA_PREDETERMINADA}
          modoInicial={modoInicial}
        />
      </Tarjeta>
    </div>
  );
}
