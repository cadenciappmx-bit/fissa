import "server-only";
// Catálogo vigente para la app: índice en memoria por edición (las ediciones no cambian una vez importadas)
// y la decisión de los conceptos de una cuenta.
import { db } from "@/lib/db";
import { verificadorConfigurado } from "@/lib/compras/cfdi-compra";
import { contextoDeCuenta } from "@/lib/compras/servicio";
import { buscarClave } from "@/lib/sat/claves";
import { cargarDatos, edicionVigente } from "./base";
import { decidir, renglonDeDecision, type Confirmacion, type Decision, type Resolucion } from "./decision";
import { crearIndice, type IndiceCatalogo } from "./indice";

const cache = new Map<string, IndiceCatalogo>();

export class SinCatalogo extends Error {
  constructor() {
    super("Todavía no hay una edición del catálogo publicada. Pide a administración que la publique.");
  }
}

export async function indicePorEdicion(edicion: string): Promise<IndiceCatalogo> {
  const hit = cache.get(edicion);
  if (hit) return hit;
  const e = await db.edicionCatalogo.findUniqueOrThrow({ where: { edicion } });
  const indice = crearIndice(e.edicion, await cargarDatos(db, e.id));
  cache.set(edicion, indice);
  return indice;
}

/** Índice de la edición que rige hoy. */
export async function indiceVigente(fecha = new Date()): Promise<IndiceCatalogo> {
  const e = await edicionVigente(db, fecha);
  if (!e) throw new SinCatalogo();
  return indicePorEdicion(e.edicion);
}

export async function indiceVigenteONulo(fecha = new Date()): Promise<IndiceCatalogo | null> {
  try {
    return await indiceVigente(fecha);
  } catch (e) {
    if (e instanceof SinCatalogo) return null;
    throw e;
  }
}

export async function resolucionesDe(profesionalId: string): Promise<Resolucion[]> {
  const rs = await db.resolucionFiscal.findMany({ where: { OR: [{ profesionalId: null }, { profesionalId }] } });
  return rs.map((r) => ({ ...r, tasa: r.tasa === null ? null : Number(r.tasa) }));
}

export const INCLUIR_ARTICULO = {
  articulo: { select: { id: true, estado: true, conceptoId: true, claveSat: true, unidadVenta: true, fuenteClave: true, version: true, motivo: true } },
} as const;

type ConceptoConArticulo = {
  id: string;
  nombre: string;
  conceptoId: string | null;
  confirmacion: unknown;
  articulo: { id: string; estado: string; conceptoId: string | null; claveSat: string | null; unidadVenta: string | null; fuenteClave: string | null; version: number; motivo: string | null } | null;
};

export function decidirConcepto(
  indice: IndiceCatalogo,
  profesional: { id: string; titulo: string | null; cedula: string | null },
  c: ConceptoConArticulo,
  resoluciones: Resolucion[],
  fecha = new Date(),
): Decision {
  return decidir({
    indice,
    profesionalId: profesional.id,
    emisor: { titulo: (profesional.titulo as never) ?? null, cedula: profesional.cedula },
    concepto: { id: c.id, nombre: c.nombre, conceptoId: c.conceptoId, confirmacion: (c.confirmacion as Confirmacion | null) ?? null, articulo: (c.articulo as never) ?? null },
    resoluciones,
    fecha,
  });
}

export function claveConEstimulo(clave: string): boolean | null {
  const c = buscarClave(clave);
  return c ? c.estimuloFronterizo : null;
}

export { renglonDeDecision };

export async function contextoIdentificacion(profesionalId: string) {
  const indice = await indiceVigente();
  return { indice, ctx: await contextoDeCuenta(db, profesionalId, indice), verificador: verificadorConfigurado() };
}
