import type { Metadata } from "next";
import Link from "next/link";
import { Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { regimenesPara, usosPara } from "@/lib/pacientes/datos";
import { VIGENCIA_PREDETERMINADA, VIGENCIAS } from "@/lib/pacientes/links";
import { FormularioPacienteNuevo } from "./elegir";

export const metadata: Metadata = { title: "Nuevo paciente" };

export default async function NuevoPaciente() {
  await requerirProfesional("pacientes");
  return (
    <div className="space-y-6">
      <div>
        <Link href="/app/pacientes" className="text-sm text-verde hover:underline">
          ← Pacientes
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">Nuevo paciente</h1>
      </div>
      <Tarjeta>
        <FormularioPacienteNuevo
          regimenes={regimenesPara(null)}
          usos={usosPara(null, null)}
          vigencias={VIGENCIAS}
          predeterminada={VIGENCIA_PREDETERMINADA}
        />
      </Tarjeta>
    </div>
  );
}
