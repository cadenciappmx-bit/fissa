// Cierre de expedientes de servicios (EXENCION, ALCANCE, CONCEPTO_NUEVO sin artículo). Toda excepción
// termina en una de dos salidas, y queda en la bitácora:
//  · RESOLUCION: se documenta una ResolucionFiscal (clave, unidad, IVA, fundamento y documento) que el
//    motor reutiliza para esa cuenta (o para todas) mientras siga vigente.
//  · RESPUESTA: se explica al profesional por qué no procede y se borra la respuesta que abrió el
//    expediente, para que vuelva a contestar con esa explicación a la vista.
// Los expedientes de artículos (productos) se cierran con resolverExpediente de compras/servicio.ts.
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { claveVigente } from "../sat/claves";
import { respuestaQueQuita } from "./cuenta";
import type { Confirmacion } from "./decision";
import type { IndiceCatalogo } from "./indice";

type Db = PrismaClient;

/** El supuesto que una resolución documenta, según lo que contestó el profesional. */
export function supuestoDeSolicitud(control: string | undefined, datos: Confirmacion | null): string | null {
  if (control === "MEDICION" && datos?.incluida === "no") return "AUTONOMO";
  if (control === "ESTUDIO" && datos?.estudio && datos.alcance) return `${datos.estudio.toUpperCase()}:${datos.alcance}`;
  return null;
}

/** El campo de la confirmación que abrió el expediente (se borra si la respuesta es «no procede»). */
function campoQueAbrio(datos: Confirmacion | null): keyof Confirmacion | null {
  if (!datos) return null;
  if (datos.ordinario === "exencion_solicitada" || datos.ordinario === "no") return "ordinario";
  if (datos.territorio === "no") return "territorio";
  if (datos.prestador === "no") return "prestador";
  if (datos.incluida === "no") return "incluida";
  if (datos.alcance) return "alcance";
  return null;
}

export type CierreServicio =
  | {
      modo: "RESOLUCION";
      claveSat: string;
      unidad: string;
      factor: "Tasa" | "Exento";
      tasa: number | null;
      fundamento: string;
      documento: string;
      paraTodas: boolean;
      respuesta: string;
    }
  | { modo: "RESPUESTA"; respuesta: string };

export async function cerrarSolicitudServicio(db: Db, args: { solicitudId: string; responsable: string; indice: IndiceCatalogo; cierre: CierreServicio; fecha?: Date }) {
  const s = await db.solicitudRevision.findUniqueOrThrow({ where: { id: args.solicitudId } });
  if (s.estado !== "ABIERTA") throw new Error("El expediente ya está cerrado.");
  if (s.articuloId) throw new Error("Este expediente es de un artículo: se resuelve con su producto y clave.");
  const respuesta = args.cierre.respuesta.trim();
  if (respuesta.length < 10) throw new Error("Explica la decisión en una frase: es lo que verá el profesional.");
  const datos = (s.datos as Confirmacion | null) ?? null;
  const fecha = args.fecha ?? new Date();

  if (args.cierre.modo === "RESOLUCION") {
    const c = args.cierre;
    const perfil = args.indice.perfilDe(s.conceptoId);
    const supuesto = supuestoDeSolicitud(perfil?.control, datos);
    if (!s.conceptoId || !supuesto) throw new Error("Este expediente no se cierra con una resolución: responde por qué no procede.");
    if (c.claveSat === "01010101") throw new Error("No se usa la clave genérica.");
    if (!claveVigente(c.claveSat)) throw new Error("La clave no existe en el catálogo del SAT vigente.");
    if (c.unidad !== "E48") throw new Error("Un servicio se factura con unidad E48.");
    if (c.factor === "Tasa" && c.tasa !== 0.16 && c.tasa !== 0) throw new Error("La tasa debe ser 0.16 o 0.");
    if (c.factor === "Exento" && c.tasa !== null) throw new Error("Exento no lleva tasa: déjala vacía (no es lo mismo que tasa 0).");
    if (!c.fundamento.trim() || !c.documento.trim()) throw new Error("Falta el fundamento o el documento de la resolución.");
    return db.$transaction(async (tx) => {
      const previas = await tx.resolucionFiscal.count({ where: { conceptoId: s.conceptoId!, supuesto, profesionalId: c.paraTodas ? null : s.profesionalId } });
      const r = await tx.resolucionFiscal.create({
        data: {
          conceptoId: s.conceptoId!,
          supuesto,
          profesionalId: c.paraTodas ? null : s.profesionalId,
          claveSat: c.claveSat,
          unidad: c.unidad,
          factor: c.factor,
          tasa: c.tasa,
          fundamento: c.fundamento.trim(),
          documento: c.documento.trim(),
          aprobadaPor: args.responsable,
          vigenteDesde: fecha,
          version: previas + 1,
        },
      });
      await tx.bitacoraCatalogo.create({
        data: { usuario: args.responsable, accion: "RESOLUCION", edicion: args.indice.edicion, entidad: "ResolucionFiscal", entidadId: r.id, detalle: { solicitudId: s.id, supuesto } },
      });
      return tx.solicitudRevision.update({
        where: { id: s.id },
        data: {
          estado: "RESUELTA",
          respuesta,
          resueltaPor: args.responsable,
          resueltaEn: fecha,
          decision: { resolucionId: r.id, supuesto, claveSat: c.claveSat, factor: c.factor, tasa: c.tasa, edicion: args.indice.edicion },
        },
      });
    });
  }

  return db.$transaction(async (tx) => {
    const campo = campoQueAbrio(datos);
    if (s.conceptoPersonalId && campo) {
      const cp = await tx.conceptoPersonal.findUnique({ where: { id: s.conceptoPersonalId } });
      if (cp) {
        const conf = { ...((cp.confirmacion as Confirmacion | null) ?? {}) };
        delete conf[campo];
        await tx.conceptoPersonal.update({ where: { id: cp.id }, data: { confirmacion: conf as Prisma.InputJsonValue } });
      }
    }
    await tx.bitacoraCatalogo.create({
      data: { usuario: args.responsable, accion: "RESPUESTA", edicion: args.indice.edicion, entidad: "SolicitudRevision", entidadId: s.id, detalle: { campo } },
    });
    return tx.solicitudRevision.update({
      where: { id: s.id },
      data: { estado: s.tipo === "CONCEPTO_NUEVO" ? "RESUELTA" : "RECHAZADA", respuesta, resueltaPor: args.responsable, resueltaEn: fecha, decision: { campoReiniciado: campo } },
    });
  });
}

/** El profesional cambia una respuesta que abrió un expediente: se cierra el expediente y vuelve a preguntar. */
export async function cambiarRespuesta(db: Db, args: { profesionalId: string; conceptoPersonalId: string; quien: string }) {
  const cp = await db.conceptoPersonal.findFirstOrThrow({ where: { id: args.conceptoPersonalId, profesionalId: args.profesionalId } });
  // Si la respuesta anterior lo había quitado de la lista, vuelve a la lista para contestar otra vez
  const anterior = Object.entries((cp.confirmacion as Record<string, unknown> | null) ?? {});
  const vuelve = anterior.some(([campo, valor]) => typeof valor === "string" && respuestaQueQuita(campo, valor));
  await db.$transaction([
    db.conceptoPersonal.update({ where: { id: cp.id }, data: { confirmacion: {}, ...(vuelve ? { activo: true } : {}) } }),
    db.solicitudRevision.updateMany({
      where: { conceptoPersonalId: cp.id, estado: "ABIERTA" },
      data: { estado: "RECHAZADA", respuesta: "El profesional cambió su respuesta.", resueltaPor: args.quien, resueltaEn: new Date() },
    }),
  ]);
}
