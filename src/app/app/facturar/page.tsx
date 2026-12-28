import type { Metadata } from "next";
import catalogos from "../../../../data/sat/catalogos.json";
import { Aviso, BotonLink } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { claveConEstimulo, decidirConcepto, INCLUIR_ARTICULO, indiceVigenteONulo, renglonDeDecision, resolucionesDe } from "@/lib/catalogo/servidor";
import type { Pregunta } from "@/lib/compras/identificar";
import { emisorParaMotor } from "@/lib/facturacion/emitir";
import { datosCompletos, personaDeRfc } from "@/lib/pacientes/datos";
import { Facturar, type ConceptoUI, type CorrigeUI, type PacienteUI } from "./facturar";

import { MENSAJE_VENCIDA, puedeFacturarNuevas } from "@/lib/plan-datos";
import { puede } from "@/lib/permisos";

export const metadata: Metadata = { title: "Facturar" };

export default async function PaginaFacturar({ searchParams }: PageProps<"/app/facturar">) {
  const { usuario: sesionUsuario, profesional: sesion } = await requerirProfesional("facturar");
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

  // Con el plan vencido no se hacen facturas nuevas; rehacer una ya timbrada sí.
  if (typeof parametros.corrige !== "string" && !(await puedeFacturarNuevas(db, profesional.id))) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Facturar</h1>
        <p className="text-gris">{MENSAJE_VENCIDA}</p>
        {puede(sesionUsuario.rol, "configuracion") ? <BotonLink href="/app/configuracion">Ver cómo pagar</BotonLink> : <p className="text-gris">Avísale al dueño de la cuenta.</p>}
      </div>
    );
  }

  const indice = await indiceVigenteONulo();
  if (!indice) return <Aviso tipo="aviso">Todavía no hay una edición del catálogo publicada: no se puede facturar hasta que administración la publique.</Aviso>;
  const [consultorios, conceptos, pacientes, resoluciones] = await Promise.all([
    db.consultorio.findMany({ where: { profesionalId: profesional.id, activo: true }, orderBy: { serie: "asc" } }),
    db.conceptoPersonal.findMany({
      where: { profesionalId: profesional.id, activo: true },
      orderBy: [{ favorito: "desc" }, { orden: "asc" }],
      include: { ...INCLUIR_ARTICULO, articulo: { select: { ...INCLUIR_ARTICULO.articulo.select, pregunta: true } } },
    }),
    db.paciente.findMany({ where: { profesionalId: profesional.id }, orderBy: { actualizado: "desc" }, take: 2000 }),
    resolucionesDe(profesional.id),
  ]);

  // Cada concepto llega ya decidido por el catálogo vigente; si está bloqueado, con su pregunta o su ruta.
  const conceptosUI: ConceptoUI[] = conceptos.map((c) => {
    const d = decidirConcepto(indice, profesional, c, resoluciones);
    const precio = c.precio === null ? null : Number(c.precio);
    const r = renglonDeDecision(d, c, { cantidad: 1, precio: precio ?? NaN, precioConIva: c.precioConIva }, claveConEstimulo);
    const preguntaArticulo = c.articulo?.estado === "PREGUNTA" ? (c.articulo.pregunta as Pregunta | null) : null;
    return {
      ...r,
      id: c.id,
      nombre: c.nombre,
      frecuente: c.favorito,
      precio,
      resolver:
        !d.ok && d.pregunta
          ? { servicio: d.pregunta }
          : preguntaArticulo && preguntaArticulo.tipo !== "REVENTA"
            ? { articuloId: c.articulo!.id, pregunta: preguntaArticulo }
            : null,
    };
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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{corrige ? `Rehacer la factura ${corrige.folio}` : "Facturar"}</h1>
        <p className="text-gris">El IVA, el uso y las retenciones se ponen solos según tu profesión, tu consultorio y tu paciente.</p>
      </div>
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
      />
    </div>
  );
}
