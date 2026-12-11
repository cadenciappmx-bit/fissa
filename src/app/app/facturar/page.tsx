import type { Metadata } from "next";
import catalogos from "../../../../data/sat/catalogos.json";
import { Aviso, BotonLink } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { emisorParaMotor, renglonDeConcepto } from "@/lib/facturacion/emitir";
import { datosCompletos, personaDeRfc } from "@/lib/pacientes/datos";
import { Facturar, type ConceptoUI, type PacienteUI } from "./facturar";

export const metadata: Metadata = { title: "Facturar" };

export default async function PaginaFacturar({ searchParams }: PageProps<"/app/facturar">) {
  const { profesional: sesion } = await requerirProfesional("facturar");
  const parametros = await searchParams;
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: sesion.id } });

  if (profesional.pasoAlta < 4) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Facturar</h1>
        <Aviso tipo="aviso" titulo="Antes de facturar, termina tu alta">
          Faltan tus precios, tus consultorios o tus datos fiscales y sellos.
        </Aviso>
        <BotonLink href="/app/alta">Terminar mi alta</BotonLink>
      </div>
    );
  }

  const [consultorios, conceptos, pacientes] = await Promise.all([
    db.consultorio.findMany({ where: { profesionalId: profesional.id, activo: true }, orderBy: { serie: "asc" } }),
    db.concepto.findMany({
      where: { profesionalId: profesional.id, activo: true, tipo: { not: "PARTE_DEL_SERVICIO" } },
      orderBy: [{ frecuente: "desc" }, { orden: "asc" }],
      include: { maestro: { select: { confianza: true, nota: true } } },
    }),
    db.paciente.findMany({ where: { profesionalId: profesional.id }, orderBy: { actualizado: "desc" }, take: 2000 }),
  ]);

  const conceptosUI: ConceptoUI[] = conceptos.map((c) => {
    const r = renglonDeConcepto(c, { cantidad: 1, precio: Number(c.precio) });
    return { ...r, id: c.id, nombre: c.nombre, frecuente: c.frecuente, precio: Number(c.precio) };
  });
  const pacientesUI: PacienteUI[] = pacientes.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    rfc: p.rfc,
    regimenFiscal: p.regimenFiscal,
    codigoPostal: p.codigoPostal,
    usoCfdi: p.usoCfdi,
    persona: personaDeRfc(p.rfc),
    completo: datosCompletos(p),
    email: p.email,
  }));
  const pacienteInicial = typeof parametros.paciente === "string" ? parametros.paciente : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Facturar</h1>
        <p className="text-gris">El IVA, el uso y las retenciones se ponen solos según tu profesión, tu consultorio y tu paciente.</p>
      </div>
      <Facturar
        emisor={{ ...emisorParaMotor(profesional), sellosVencen: profesional.sellosVencen?.toISOString() ?? null }}
        consultorios={consultorios.map((c) => ({
          id: c.id,
          nombre: c.nombre,
          codigoPostal: c.codigoPostal,
          zona: c.zona,
          avisoFronterizo: c.avisoFronterizo,
          serie: c.serie,
          folioSiguiente: c.folioSiguiente,
        }))}
        conceptos={conceptosUI}
        pacientes={pacientesUI}
        usos={catalogos.usosCfdi}
        pacienteInicial={pacientesUI.some((p) => p.id === pacienteInicial) ? pacienteInicial : null}
        ahora={new Date().toISOString()}
      />
    </div>
  );
}
