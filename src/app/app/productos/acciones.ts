"use server";

// Agregar productos sin saberse claves: se describe en palabras y Fissa pone la clave, la unidad y el IVA.
import { z } from "zod";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { conceptoParaPantalla, INCLUIR_MAESTRO, type ConceptoUI } from "@/lib/facturacion/conceptos";
import { buscarClave, UNIDADES_PRODUCTO } from "@/lib/sat/claves";
import {
  claveDentroDe,
  nombreDesdeSat,
  sugerirClaves,
  tasaCeroPermitida,
  tipoSugerido,
  unidadSugerida,
  varianteDe,
  type TipoProducto,
} from "@/lib/sat/sugerencias";

export type SugerenciaUI = {
  clave: string;
  /** Cómo lo registra el SAT. */
  descripcion: string;
  nombre: string;
  unidad: string;
  tipo: TipoProducto;
  /** El SAT no le da el estímulo fronterizo: va al 16% también en la frontera. */
  sinEstimulo: boolean;
};

export type ResultadoProducto = { ok: true; concepto: ConceptoUI } | { ok: false; error: string };

const MAESTRO_MEDICINA = "Medicina de patente vendida aparte (ej. antimicótico)";
const MAESTRO_ALIMENTO = "Alimentos no preparados (fruta, verdura, despensa)";

function limpiarNombre(texto: unknown): string {
  const t = String(texto ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function precioValido(precio: unknown): number | null {
  const n = Number(precio);
  return Number.isFinite(n) && n >= 0 && n <= 9_999_999 ? Math.round(n * 100) / 100 : null;
}

/**
 * Propuestas del SAT para lo que escribió. Con `desdeId` (un concepto «Según …») solo busca
 * en la familia que le corresponde, para que el IVA del concepto siga siendo el correcto.
 */
export async function sugerirProductos(texto: string, desdeId?: string | null): Promise<SugerenciaUI[]> {
  const { profesional } = await requerirProfesional("facturar");
  const q = String(texto ?? "").slice(0, 80);
  let dentro = null;
  let servicio = false;
  if (desdeId) {
    const desde = await db.concepto.findFirst({ where: { id: desdeId, profesionalId: profesional.id }, include: INCLUIR_MAESTRO });
    if (!desde) return [];
    dentro = varianteDe(desde.maestro?.concepto);
    servicio = desde.tipo === "SERVICIO";
  }
  return sugerirClaves(q, { dentro, soloProductos: !servicio, limite: 6 }).map((s) => ({
    clave: s.clave,
    descripcion: s.descripcion,
    nombre: nombreDesdeSat(s.descripcion),
    unidad: servicio ? "E48" : unidadSugerida(s.clave, s.descripcion),
    tipo: tipoSugerido(s.clave),
    sinEstimulo: !s.estimuloFronterizo,
  }));
}

const esquemaElegir = z.object({
  desdeId: z.string().min(1),
  clave: z.string().regex(/^\d{8}$/),
  nombre: z.string().max(200).optional(),
  precio: z.number().optional(),
});

/**
 * Del concepto general («Medicina de patente…») a uno concreto («Clotrimazol»): se guarda en el
 * catálogo con su clave para que la próxima vez salga directo. Si ya existía, se reutiliza.
 */
export async function elegirProducto(entrada: z.input<typeof esquemaElegir>): Promise<ResultadoProducto> {
  const { profesional } = await requerirProfesional("facturar");
  const datos = esquemaElegir.safeParse(entrada);
  if (!datos.success) return { ok: false, error: "No entendimos qué elegiste. Intenta de nuevo." };
  const { desdeId, clave } = datos.data;

  const desde = await db.concepto.findFirst({ where: { id: desdeId, profesionalId: profesional.id }, include: INCLUIR_MAESTRO });
  if (!desde) return { ok: false, error: "Ese concepto ya no está en tu catálogo." };
  const sat = buscarClave(clave);
  const variante = varianteDe(desde.maestro?.concepto);
  if (!sat || !claveDentroDe(clave, variante)) return { ok: false, error: "Esa opción no corresponde a este concepto. Elige otra." };

  const opcion = variante?.opciones.find((o) => o.clave === clave);
  const nombre = limpiarNombre(datos.data.nombre) || opcion?.nombre || nombreDesdeSat(sat.descripcion);
  if (nombre.length < 2) return { ok: false, error: "Escribe cómo se llama." };
  const unidad = desde.tipo === "SERVICIO" ? "E48" : (opcion?.unidad ?? unidadSugerida(clave, sat.descripcion));
  const precio = precioValido(datos.data.precio) || Number(desde.precio);

  const existente = await db.concepto.findFirst({
    where: { profesionalId: profesional.id, maestroId: desde.maestroId, claveSat: clave, tipo: desde.tipo },
    include: INCLUIR_MAESTRO,
  });
  if (existente) {
    const c = existente.activo ? existente : await db.concepto.update({ where: { id: existente.id }, data: { activo: true }, include: INCLUIR_MAESTRO });
    return { ok: true, concepto: conceptoParaPantalla(c) };
  }

  const creado = await db.concepto.create({
    data: {
      profesionalId: profesional.id,
      maestroId: desde.maestroId,
      nombre,
      tipo: desde.tipo,
      iva: desde.iva,
      claveSat: clave,
      unidad,
      precio,
      precioConIva: desde.precioConIva,
      orden: desde.orden,
    },
    include: INCLUIR_MAESTRO,
  });
  return { ok: true, concepto: conceptoParaPantalla(creado) };
}

const esquemaNuevo = z.object({
  nombre: z.string().max(200),
  clave: z.string().regex(/^\d{8}$/),
  unidad: z.enum(UNIDADES_PRODUCTO),
  tipo: z.enum(["medicina", "alimento", "otro"]),
  precio: z.number().optional(),
});

/** Un producto que no estaba en el catálogo de su profesión. */
export async function crearProducto(entrada: z.input<typeof esquemaNuevo>): Promise<ResultadoProducto> {
  const { profesional } = await requerirProfesional("facturar");
  const datos = esquemaNuevo.safeParse(entrada);
  if (!datos.success) return { ok: false, error: "Revisa el nombre, cómo lo registra el SAT y la unidad." };
  const { clave, unidad, tipo } = datos.data;
  const nombre = limpiarNombre(datos.data.nombre);
  if (nombre.length < 2) return { ok: false, error: "Escribe cómo se llama el producto." };

  const sat = buscarClave(clave);
  if (!sat || Number(clave.slice(0, 2)) >= 70) return { ok: false, error: "Elige cómo lo registra el SAT de la lista." };
  if (tipo !== "otro" && !tasaCeroPermitida(clave)) {
    return { ok: false, error: "Para el 0% el SAT debe registrarlo como medicina o alimento. Elige otra opción de la lista o márcalo como «Otro producto»." };
  }

  // Si es medicina o alimento, se liga al concepto general para heredar sus notas «Por verificar».
  const maestro =
    tipo === "otro"
      ? null
      : await db.conceptoMaestro.findFirst({ where: { concepto: tipo === "medicina" ? MAESTRO_MEDICINA : MAESTRO_ALIMENTO, activo: true } });

  const existente = await db.concepto.findFirst({
    where: { profesionalId: profesional.id, claveSat: clave, nombre: { equals: nombre, mode: "insensitive" } },
    include: INCLUIR_MAESTRO,
  });
  if (existente) {
    const c = existente.activo ? existente : await db.concepto.update({ where: { id: existente.id }, data: { activo: true }, include: INCLUIR_MAESTRO });
    return { ok: true, concepto: conceptoParaPantalla(c) };
  }

  const ultimo = await db.concepto.aggregate({ where: { profesionalId: profesional.id }, _max: { orden: true } });
  const creado = await db.concepto.create({
    data: {
      profesionalId: profesional.id,
      maestroId: maestro?.id ?? null,
      nombre,
      tipo: "PRODUCTO",
      iva: tipo === "otro" ? "TASA_16" : "TASA_0",
      claveSat: clave,
      unidad,
      precio: precioValido(datos.data.precio) ?? 0,
      precioConIva: true,
      orden: (ultimo._max.orden ?? 0) + 1,
    },
    include: INCLUIR_MAESTRO,
  });
  return { ok: true, concepto: conceptoParaPantalla(creado) };
}
