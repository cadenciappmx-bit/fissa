import type { Metadata } from "next";
import catalogos from "../../../../data/sat/catalogos.json";
import { Aviso, BotonLink } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { indiceVigenteONulo } from "@/lib/catalogo/servidor";
import { emisorParaMotor } from "@/lib/facturacion/emitir";
import { datosCompletos, personaDeRfc } from "@/lib/pacientes/datos";
import { conceptosParaFacturar } from "./conceptos";
import { cookies } from "next/headers";
import { Facturar, type CorrigeUI, type PacienteUI } from "./facturar";
import { PREFERENCIA_CONSULTORIO } from "./preferencias";

import { permisoParaFacturar } from "@/lib/plan-datos";
import { puede } from "@/lib/permisos";

export const metadata: Metadata = { title: "Nueva factura" };

export default async function PaginaFacturar({ searchParams }: PageProps<"/app/facturar">) {
  const { usuario: sesionUsuario, profesional: sesion } = await requerirProfesional("facturar");
  const parametros = await searchParams;
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: sesion.id } });

  if (profesional.pasoAlta < 4) {
    return (
      <div className="space-y-4">
        <h1 className="titulo-pagina">Facturar</h1>
        <Aviso tipo="aviso" titulo="Antes de facturar, termina tu alta">
          Faltan tus precios, tus consultorios o tus datos fiscales y sellos.
        </Aviso>
        <BotonLink href="/app/alta">Terminar mi alta</BotonLink>
      </div>
    );
  }

  // Sin plan vigente (o con las facturas de la prueba usadas) no se hacen facturas nuevas; rehacer una ya timbrada sí.
  const permiso = typeof parametros.corrige === "string" ? ({ ok: true } as const) : await permisoParaFacturar(db, profesional.id);
  if (!permiso.ok) {
    return (
      <div className="space-y-4">
        <h1 className="titulo-pagina">Facturar</h1>
        <p className="text-gris">{permiso.mensaje}</p>
        {puede(sesionUsuario.rol, "configuracion") ? <BotonLink href="/app/configuracion">Ver cómo pagar</BotonLink> : <p className="text-gris">Avísale al dueño de la cuenta.</p>}
      </div>
    );
  }

  const indice = await indiceVigenteONulo();
  if (!indice) return <Aviso tipo="aviso">Todavía no hay una edición del catálogo publicada: no se puede facturar hasta que administración la publique.</Aviso>;
  const [consultorios, conceptosUI, pacientes] = await Promise.all([
    db.consultorio.findMany({ where: { profesionalId: profesional.id, activo: true }, orderBy: { serie: "asc" } }),
    conceptosParaFacturar(indice, profesional),
    db.paciente.findMany({ where: { profesionalId: profesional.id }, orderBy: { actualizado: "desc" }, take: 2000 }),
  ]);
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

  // ?corrige=<id>: rehacer una factura timbrada (la nueva la sustituye y la original se cancela con motivo 01).
  const original =
    typeof parametros.corrige === "string"
      ? await db.factura.findFirst({
          where: { id: parametros.corrige, profesionalId: profesional.id, estado: "TIMBRADA", cancelacionSolicitada: null },
          include: { renglones: { orderBy: { orden: "asc" } }, sustituta: { select: { estado: true } } },
        })
      : null;
  const activos = new Set(conceptosUI.map((c) => c.id));
  const corrige: CorrigeUI | null =
    original && (!original.sustituta || original.sustituta.estado === "BORRADOR")
      ? {
          id: original.id,
          folio: `${original.serie}-${original.folio}`,
          consultorioId: original.consultorioId,
          pacienteId: original.pacienteId,
          lineas: original.renglones
            .filter((r) => r.conceptoId && activos.has(r.conceptoId))
            .map((r) => ({
              conceptoId: r.conceptoId!,
              cantidad: Number(r.cantidad),
              precio: Number(r.precioCapturado),
              descripcion: r.descripcion,
            })),
          pago: original.metodoPago === "PPD" ? "pendiente" : (original.formaPago as CorrigeUI["pago"]),
          usoCfdi: original.usoCfdi || null,
        }
      : null;

  return (
    <div className="space-y-4">
      {typeof parametros.corrige === "string" && !corrige && (
        <Aviso tipo="aviso">Esa factura ya no se puede rehacer: puede que ya esté cancelada o que ya tenga otra que la sustituye.</Aviso>
      )}
      <Facturar
        emisor={{ ...emisorParaMotor(profesional), sellosVencen: profesional.sellosVencen?.toISOString() ?? null }}
        consultorios={consultorios.map((c) => ({
          id: c.id,
          nombre: c.nombre,
          codigoPostal: c.codigoPostal,
          zona: c.zona,
          avisoFronterizo: c.avisoFronterizo,
          acuseEstimulo: c.acuseEstimulo,
          serie: c.serie,
          folioSiguiente: c.folioSiguiente,
        }))}
        conceptos={conceptosUI}
        pacientes={pacientesUI}
        usos={catalogos.usosCfdi}
        pacienteInicial={pacientesUI.some((p) => p.id === pacienteInicial) ? pacienteInicial : null}
        ahora={new Date().toISOString()}
        corrige={corrige}
        consultorioPreferido={(await cookies()).get(PREFERENCIA_CONSULTORIO)?.value ?? null}
        titulo={corrige ? `Rehacer la factura ${corrige.folio}` : "Nueva factura"}
      />
    </div>
  );
}
