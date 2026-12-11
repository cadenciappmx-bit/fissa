import type { Metadata } from "next";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { FormularioFiscal } from "./formulario";

function diasHasta(fecha: Date) {
  return Math.floor((fecha.getTime() - Date.now()) / 86_400_000);
}

export const metadata: Metadata = { title: "Datos fiscales y sellos" };

export default async function PasoDatosFiscales() {
  const { profesional } = await requerirProfesional("configuracion");
  const p = await db.profesional.findUniqueOrThrow({ where: { id: profesional.id } });
  return (
    <FormularioFiscal
      inicial={{
        rfc: p.rfc ?? "",
        razonSocial: p.razonSocial ?? "",
        regimenFiscal: p.regimenFiscal ?? "",
        cpFiscal: p.cpFiscal ?? "",
      }}
      sellos={
        p.noCertificado && p.sellosVencen
          ? {
              noCertificado: p.noCertificado,
              vence: p.sellosVencen.toISOString(),
              diasParaVencer: diasHasta(p.sellosVencen),
            }
          : null
      }
    />
  );
}
