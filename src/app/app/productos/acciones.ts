"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requerirProfesional } from "@/lib/auth";
import { indiceVigente, SinCatalogo } from "@/lib/catalogo/servidor";
import { verificadorConfigurado } from "@/lib/compras/cfdi-compra";
import { LIMITE_BYTES } from "@/lib/compras/xml-seguro";
import { sugerirClaves } from "@/lib/sat/claves";
import {
  confirmarConEmpaque,
  decidirLote,
  importarCompras,
  nuevoArticulo,
  PREGUNTA_REVENTA,
  responderArticulo,
  vincularGtin,
  type DecisionLote,
  type ResultadoArchivo,
  type Resumen,
} from "@/lib/compras/servicio";
import { db } from "@/lib/db";

export type EstadoProductos = { error?: string; ok?: string; resumen?: Resumen; archivos?: ResultadoArchivo[] };

const MAX_ARCHIVOS = 30;
const DECISIONES = PREGUNTA_REVENTA.opciones.map((o) => o.valor) as [DecisionLote, ...DecisionLote[]];

function errorDe(e: unknown): EstadoProductos {
  if (e instanceof SinCatalogo) return { error: e.message };
  if (e instanceof Error && /no válida|no tiene una pregunta|código|unidad/i.test(e.message)) return { error: e.message };
  console.error(e);
  return { error: "No pudimos guardarlo. Intenta de nuevo." };
}

/** Facturas de compra (XML): se leen aquí y no se guarda el archivo, solo los datos con su procedencia. */
export async function importarXml(_: EstadoProductos, form: FormData): Promise<EstadoProductos> {
  const { profesional: sesion } = await requerirProfesional("catalogo");
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: sesion.id }, select: { id: true, rfc: true } });
  if (!profesional.rfc) return { error: "Primero registra tu RFC en tus datos fiscales: las compras se validan contra él." };
  const archivos = form.getAll("xml").filter((f): f is File => f instanceof File && f.size > 0);
  if (!archivos.length) return { error: "Elige uno o más archivos XML de tus compras." };
  if (archivos.length > MAX_ARCHIVOS) return { error: `Sube hasta ${MAX_ARCHIVOS} archivos a la vez.` };
  const leidos: { nombre: string; contenido: string }[] = [];
  const rechazados: ResultadoArchivo[] = [];
  for (const f of archivos) {
    if (f.size > LIMITE_BYTES) rechazados.push({ archivo: f.name, resultado: "rechazada", error: "Pasa de 4 MB." });
    else if (!/\.xml$/i.test(f.name)) rechazados.push({ archivo: f.name, resultado: "rechazada", error: "No es un archivo .xml." });
    else leidos.push({ nombre: f.name.slice(0, 120), contenido: await f.text() });
  }
  try {
    const r = await importarCompras(db, { profesionalId: profesional.id, rfc: profesional.rfc, indice: await indiceVigente(), verificador: verificadorConfigurado(), archivos: leidos });
    if (r.archivos.some((a) => a.resultado === "importada")) await db.profesional.update({ where: { id: profesional.id }, data: { vendeProductos: true } });
    refresh();
    return { resumen: r.resumen, archivos: [...r.archivos, ...rechazados] };
  } catch (e) {
    return errorDe(e);
  }
}

const esquemaLote = z.object({
  articuloIds: z.array(z.string().min(1)).min(1).max(500),
  decision: z.enum(DECISIONES),
  excepciones: z.record(z.string(), z.enum(DECISIONES)).default({}),
  precios: z.record(z.string(), z.number().positive().max(9_999_999).nullable()).default({}),
});

/** «¿Los vendes tal como los compras?» para todo el lote, con excepciones por artículo. */
export async function decidirLoteAccion(_: EstadoProductos, form: FormData): Promise<EstadoProductos> {
  const { usuario, profesional } = await requerirProfesional("catalogo");
  let datos: z.infer<typeof esquemaLote>;
  try {
    datos = esquemaLote.parse(JSON.parse(String(form.get("datos") ?? "")));
  } catch {
    return { error: "No entendimos la respuesta. Recarga la página." };
  }
  try {
    const conteo = await decidirLote(db, { profesionalId: profesional.id, ...datos, indice: await indiceVigente(), quien: usuario.email });
    refresh();
    const n = Object.values(conteo).reduce((s, x) => s + x, 0);
    return { ok: `Listo: ${n} ${n === 1 ? "artículo" : "artículos"}.` };
  } catch (e) {
    return errorDe(e);
  }
}

const precio = z
  .string()
  .trim()
  .transform((v) => v.replace(/[$,\s]/g, ""))
  .refine((v) => v === "" || /^\d{1,7}(\.\d{1,2})?$/.test(v), "Precio no válido")
  .transform((v) => (v === "" ? null : Number(v)))
  .refine((v) => v === null || v > 0, "Si no lo cobras, déjalo sin precio.");

export async function responderAccion(_: EstadoProductos, form: FormData): Promise<EstadoProductos> {
  const { usuario, profesional } = await requerirProfesional("catalogo");
  const p = precio.safeParse(String(form.get("precio") ?? ""));
  if (!p.success) return { error: p.error.issues[0].message };
  const valor = String(form.get("valor") ?? "").trim();
  if (!valor) return { error: "Elige una opción o escribe qué es." };
  try {
    await responderArticulo(db, { profesionalId: profesional.id, articuloId: String(form.get("articuloId") ?? ""), valor, indice: await indiceVigente(), quien: usuario.email, precio: p.data });
    refresh();
    return { ok: "Guardado." };
  } catch (e) {
    return errorDe(e);
  }
}

/** Busca claves de producto en el catálogo del SAT por palabras (solo lectura). `ambito` limita a un segmento, p. ej. «51». */
export async function buscarClavesSat(consulta: string, ambito?: string): Promise<{ clave: string; descripcion: string }[]> {
  await requerirProfesional("catalogo");
  const q = String(consulta ?? "").trim().slice(0, 80);
  if (q.length < 3) return [];
  const segmento = typeof ambito === "string" && /^\d{2}$/.test(ambito) ? ambito : undefined;
  return sugerirClaves(q, { ambito: segmento, limite: 12 }).map(({ clave, descripcion }) => ({ clave, descripcion }));
}

export async function confirmarEmpaqueAccion(_: EstadoProductos, form: FormData): Promise<EstadoProductos> {
  const { profesional } = await requerirProfesional("catalogo");
  try {
    await confirmarConEmpaque(db, { profesionalId: profesional.id, articuloId: String(form.get("articuloId") ?? ""), indice: await indiceVigente() });
    refresh();
    return {};
  } catch (e) {
    return errorDe(e);
  }
}

/** Buscar o agregar por nombre o código de barras. Un código conocido abre su artículo sin preguntas. */
export async function buscarArticulo(_: EstadoProductos, form: FormData): Promise<EstadoProductos> {
  const { profesional } = await requerirProfesional("catalogo");
  const texto = String(form.get("texto") ?? "").trim().slice(0, 200);
  if (texto.length < 2) return { error: "Escribe el nombre del producto o escanea su código." };
  const esCodigo = /^\d{8,14}$/.test(texto);
  let id: string;
  try {
    const r = await nuevoArticulo(db, { profesionalId: profesional.id, nombre: esCodigo ? `Código ${texto}` : texto, gtin: esCodigo ? texto : null, indice: await indiceVigente() });
    if (esCodigo && r.nuevo) {
      // Un código que la cuenta no conoce no dice qué es: el artículo nuevo pide el nombre del empaque
      await db.articulo.update({ where: { id: r.articuloId }, data: { motivo: "Este código aún no está vinculado: escribe el nombre del empaque una sola vez." } });
    }
    id = r.articuloId;
  } catch (e) {
    return errorDe(e);
  }
  await db.profesional.update({ where: { id: profesional.id }, data: { vendeProductos: true } });
  redirect(`/app/productos/${id}`);
}

export async function vincularGtinAccion(_: EstadoProductos, form: FormData): Promise<EstadoProductos> {
  const { usuario, profesional } = await requerirProfesional("catalogo");
  const r = await vincularGtin(db, { profesionalId: profesional.id, articuloId: String(form.get("articuloId") ?? ""), gtin: String(form.get("gtin") ?? ""), quien: usuario.email });
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: "Código vinculado: la próxima vez que lo escanees aparece solo." };
}

export async function guardarPrecioArticulo(_: EstadoProductos, form: FormData): Promise<EstadoProductos> {
  const { profesional } = await requerirProfesional("catalogo");
  const p = precio.safeParse(String(form.get("precio") ?? ""));
  if (!p.success) return { error: p.error.issues[0].message };
  const presentacion = String(form.get("presentacion") ?? "").trim().slice(0, 80) || null;
  const articuloId = String(form.get("articuloId") ?? "");
  const a = await db.articulo.findFirst({ where: { id: articuloId, profesionalId: profesional.id } });
  if (!a) return { error: "Ese artículo no es de tu cuenta." };
  await db.$transaction([
    db.articulo.update({ where: { id: a.id }, data: { presentacion } }),
    db.conceptoPersonal.updateMany({ where: { articuloId: a.id, profesionalId: profesional.id }, data: { precio: p.data } }),
  ]);
  refresh();
  return { ok: "Guardado." };
}

export async function venderProductos(form: FormData) {
  const { profesional } = await requerirProfesional("catalogo");
  await db.profesional.update({ where: { id: profesional.id }, data: { vendeProductos: form.get("vende") === "si" } });
  refresh();
}
