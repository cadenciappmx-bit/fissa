// Catálogo personal de una cuenta: servicios de la plantilla de su profesión, confirmaciones de los
// servicios (se contestan una vez), alias, variantes con precio propio, favoritos y solicitudes de
// revisión. Recibe el cliente de Prisma; todo filtra por profesionalId.
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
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

/** Respuestas que quieren decir «esto no lo facturo aparte»: el servicio sale de la lista. */
export function respuestaQueQuita(campo: string, valor: string): boolean {
  return (campo === "incluida" && valor === "si") || (campo === "independiente" && valor === "no") || (campo === "prestador" && valor === "no");
}

/**
 * Guarda la respuesta de un servicio (una vez). Ninguna respuesta abre un expediente: el motor decide
 * con el catálogo, y si la respuesta dice que no se cobra aparte, el servicio sale de la lista.
 */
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
  const quitado = respuestaQueQuita(args.campo, args.valor);
  await db.conceptoPersonal.update({ where: { id: c.id }, data: { confirmacion: confirmacion as Prisma.InputJsonValue, ...(quitado ? { activo: false } : {}) } });
  return { confirmacion, quitado };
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

/** Concepto del catálogo para un servicio de salud que no tiene concepto propio (va al 16%). */
export const SERVICIO_PROPIO = "C056";

/**
 * Un servicio que no está en la lista: entra como «Otro servicio de salud» con el nombre que le da el
 * profesional. Queda listo en cuanto elige qué lo describe mejor (una pregunta); nadie lo revisa a mano.
 */
export async function agregarServicioPropio(db: Db, args: { profesionalId: string; nombre: string; indice: IndiceCatalogo }) {
  const nombre = args.nombre.trim().replace(/\s+/g, " ").slice(0, 120);
  if (nombre.length < 3) throw new Error("Escribe cómo se llama el servicio.");
  const cat = args.indice.concepto(SERVICIO_PROPIO);
  if (!cat) throw new Error("Este servicio no está en el catálogo vigente.");
  const orden = await db.conceptoPersonal.count({ where: { profesionalId: args.profesionalId } });
  return db.conceptoPersonal.create({ data: { profesionalId: args.profesionalId, conceptoId: cat.concepto_id, nombre, precio: null, orden } });
}
