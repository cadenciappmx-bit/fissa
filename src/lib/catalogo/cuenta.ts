// Catálogo personal de una cuenta: servicios de la plantilla de su profesión, confirmaciones de los
// servicios (se contestan una vez), alias, variantes con precio propio, favoritos y solicitudes de
// revisión. Recibe el cliente de Prisma; todo filtra por profesionalId.
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { RESPONSABLE_REVISION } from "../compras/servicio";
import { preguntaDeServicio, type Confirmacion } from "./decision";
import type { IndiceCatalogo } from "./indice";

type Db = PrismaClient;

/**
 * Agrega a la cuenta los servicios de la plantilla de su profesión que todavía no tiene (en el orden
 * de la plantilla). Los productos no se agregan: solo si dice que los vende, desde sus compras o el empaque.
 * No borra ni cambia nada de lo que ya tiene.
 */
export async function agregarServiciosDePlantilla(db: Db, profesionalId: string, profesionId: string, indice: IndiceCatalogo) {
  const plantilla = indice.plantilla(profesionId).filter((t) => t.concepto.tipo === "SERVICIO");
  const ya = new Set((await db.conceptoPersonal.findMany({ where: { profesionalId, conceptoId: { in: plantilla.map((t) => t.concepto_id) } }, select: { conceptoId: true } })).map((c) => c.conceptoId));
  let orden = await db.conceptoPersonal.count({ where: { profesionalId } });
  const nuevos = plantilla.filter((t) => !ya.has(t.concepto_id));
  if (nuevos.length) {
    await db.conceptoPersonal.createMany({
      data: nuevos.map((t, i) => ({
        profesionalId,
        conceptoId: t.concepto_id,
        nombre: t.concepto.nombre,
        precio: null,
        activo: t.origen === "ORIGEN",
        favorito: i === 0 && orden === 0,
        orden: orden++,
      })),
    });
  }
  return nuevos.length;
}

/** Qué respuestas abren un expediente interno en lugar de decidir solas. */
function expedienteDe(campo: keyof Confirmacion, valor: string, control: string): { tipo: "EXENCION" | "ALCANCE"; motivo: string } | null {
  if (campo === "ordinario" && valor === "exencion_solicitada") return { tipo: "EXENCION", motivo: "Pide facturar exento un servicio cuyo supuesto ordinario es gravado." };
  if (campo === "ordinario" && valor === "no") return { tipo: "ALCANCE", motivo: "El servicio no es la atención ordinaria del perfil: reclasificar por acto y emisor." };
  if (campo === "territorio" && valor === "no") return { tipo: "ALCANCE", motivo: "Servicio prestado a alguien fuera de México." };
  if (campo === "prestador" && valor === "no") return { tipo: "ALCANCE", motivo: "Quien presta el servicio no es quien lo factura." };
  if (campo === "incluida" && valor === "no") return { tipo: "ALCANCE", motivo: "Medición cobrada como estudio autónomo: documentar técnica e informe y revisar el alcance." };
  if (campo === "alcance" && control === "ESTUDIO") return { tipo: "ALCANCE", motivo: `Estudio de imagen: ${valor}. Validar alcance, prestador y emisor; exigir resolución documentada.` };
  return null;
}

/** Guarda la respuesta de un servicio (una vez) y abre expediente si la respuesta lo requiere. */
export async function confirmarServicio(db: Db, args: { profesionalId: string; conceptoPersonalId: string; campo: string; valor: string; indice: IndiceCatalogo; quien: string }) {
  const c = await db.conceptoPersonal.findFirstOrThrow({ where: { id: args.conceptoPersonalId, profesionalId: args.profesionalId } });
  const perfil = args.indice.perfilDe(c.conceptoId);
  if (!c.conceptoId || !perfil) throw new Error("Este concepto no está en el catálogo vigente.");
  // Solo se aceptan los campos y valores que el catálogo pregunta para este control
  const pregunta = preguntaDeServicio(args.indice, c.conceptoId, perfil.control);
  const validos: Record<string, string[]> = {};
  if (pregunta) validos[pregunta.campo] = pregunta.opciones.map((o) => o.valor);
  if (perfil.control === "ESTUDIO") validos.alcance = ["TOMA_TECNICA", "DIAGNOSTICO", "AMBOS"];
  if (perfil.control === "ESPECIALIDAD") validos.clave = args.indice.opciones(c.conceptoId).filter((o) => o.uso === "CANDIDATA").map((o) => o.clave_sat);
  if (!validos[args.campo]?.includes(args.valor)) throw new Error("Respuesta no válida.");

  const campo = args.campo as keyof Confirmacion;
  const confirmacion: Confirmacion = { ...((c.confirmacion as Confirmacion | null) ?? {}), [campo]: args.valor, edicion: args.indice.edicion, fecha: new Date().toISOString() };
  await db.conceptoPersonal.update({ where: { id: c.id }, data: { confirmacion: confirmacion as Prisma.InputJsonValue } });
  const exp = expedienteDe(campo, args.valor, perfil.control);
  if (exp) {
    const abierto = await db.solicitudRevision.findFirst({ where: { profesionalId: args.profesionalId, conceptoPersonalId: c.id, tipo: exp.tipo, estado: "ABIERTA" } });
    if (!abierto) {
      const cat = args.indice.concepto(c.conceptoId);
      await db.solicitudRevision.create({
        data: {
          profesionalId: args.profesionalId,
          conceptoPersonalId: c.id,
          conceptoId: c.conceptoId,
          tipo: exp.tipo,
          descripcion: c.nombre,
          motivo: exp.motivo,
          evidencia: [{ tipo: "RESPUESTA", fecha: new Date().toISOString(), detalle: `${campo}: ${args.valor} (por ${args.quien})` }],
          fuentes: [cat?.fuente_id, cat?.sat_id].filter(Boolean) as string[],
          responsable: RESPONSABLE_REVISION,
          datos: confirmacion as Prisma.InputJsonValue,
        },
      });
    }
  }
  return confirmacion;
}

/** Variante de un concepto (mismo concepto del catálogo, otro nombre y precio). */
export async function crearVariante(db: Db, args: { profesionalId: string; conceptoPersonalId: string; nombre: string; precio: number | null }) {
  const c = await db.conceptoPersonal.findFirstOrThrow({ where: { id: args.conceptoPersonalId, profesionalId: args.profesionalId } });
  const orden = await db.conceptoPersonal.count({ where: { profesionalId: args.profesionalId } });
  return db.conceptoPersonal.create({
    data: {
      profesionalId: args.profesionalId,
      conceptoId: c.conceptoId,
      articuloId: c.articuloId,
      nombre: args.nombre.trim().slice(0, 120),
      precio: args.precio,
      precioConIva: c.precioConIva,
      confirmacion: (c.confirmacion ?? undefined) as Prisma.InputJsonValue | undefined,
      unidad: c.unidad,
      orden,
    },
  });
}

/** Agrega un servicio del catálogo que no venía en la plantilla de su profesión. */
export async function agregarServicio(db: Db, args: { profesionalId: string; conceptoId: string; indice: IndiceCatalogo }) {
  const cat = args.indice.concepto(args.conceptoId);
  if (!cat || cat.tipo !== "SERVICIO") throw new Error("Elige un servicio del catálogo.");
  const orden = await db.conceptoPersonal.count({ where: { profesionalId: args.profesionalId } });
  return db.conceptoPersonal.create({ data: { profesionalId: args.profesionalId, conceptoId: cat.concepto_id, nombre: cat.nombre, precio: null, orden } });
}

/** Algo que no está en el catálogo: se pide a Fissa. No se factura hasta que se resuelva. */
export async function pedirConceptoNuevo(db: Db, args: { profesionalId: string; descripcion: string; tipo: "SERVICIO" | "PRODUCTO" }) {
  return db.solicitudRevision.create({
    data: {
      profesionalId: args.profesionalId,
      tipo: "CONCEPTO_NUEVO",
      descripcion: args.descripcion.trim().slice(0, 300),
      motivo: `El profesional ofrece un ${args.tipo === "SERVICIO" ? "servicio" : "producto"} que no está en el catálogo.`,
      responsable: RESPONSABLE_REVISION,
      datos: { tipo: args.tipo },
    },
  });
}
