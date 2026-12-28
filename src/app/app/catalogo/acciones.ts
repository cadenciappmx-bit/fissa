"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requerirProfesional } from "@/lib/auth";
import { cambiarRespuesta } from "@/lib/catalogo/revision";
import { agregarServicio, confirmarServicio, crearVariante, pedirConceptoNuevo } from "@/lib/catalogo/cuenta";
import { indiceVigente, SinCatalogo } from "@/lib/catalogo/servidor";
import { db } from "@/lib/db";

export type EstadoCatalogo = { error?: string; ok?: string };

const precio = z
  .string()
  .trim()
  .transform((v) => v.replace(/[$,\s]/g, ""))
  .refine((v) => v === "" || /^\d{1,7}(\.\d{1,2})?$/.test(v), "Precio no válido")
  .transform((v) => (v === "" ? null : Number(v)))
  .refine((v) => v === null || v > 0, "Un precio de cero no se factura: déjalo vacío si aún no lo decides.");

function fallo(e: unknown): EstadoCatalogo {
  if (e instanceof SinCatalogo) return { error: e.message };
  if (e instanceof Error && /no válida|catálogo/.test(e.message)) return { error: e.message };
  console.error(e);
  return { error: "No pudimos guardarlo. Intenta de nuevo." };
}

/** Nombre (alias), precio, favorito y si lo ofrece. Lo fiscal no se toca aquí. */
export async function guardarConcepto(_: EstadoCatalogo, form: FormData): Promise<EstadoCatalogo> {
  const { profesional } = await requerirProfesional("catalogo");
  const id = String(form.get("id") ?? "");
  const nombre = String(form.get("nombre") ?? "").trim();
  if (nombre.length < 2 || nombre.length > 120) return { error: "El nombre debe tener de 2 a 120 letras." };
  const p = precio.safeParse(String(form.get("precio") ?? ""));
  if (!p.success) return { error: p.error.issues[0].message };
  const r = await db.conceptoPersonal.updateMany({
    where: { id, profesionalId: profesional.id },
    data: { nombre, precio: p.data, favorito: form.get("favorito") === "on", activo: form.get("activo") === "on", precioConIva: form.get("precioConIva") !== "off" },
  });
  if (r.count !== 1) return { error: "Ese concepto no es de tu cuenta." };
  refresh();
  return { ok: "Guardado." };
}

export async function crearVarianteAccion(_: EstadoCatalogo, form: FormData): Promise<EstadoCatalogo> {
  const { profesional } = await requerirProfesional("catalogo");
  const nombre = String(form.get("nombre") ?? "").trim();
  if (nombre.length < 2) return { error: "Ponle un nombre a la variante, por ejemplo «Consulta a domicilio»." };
  const p = precio.safeParse(String(form.get("precio") ?? ""));
  if (!p.success) return { error: p.error.issues[0].message };
  try {
    await crearVariante(db, { profesionalId: profesional.id, conceptoPersonalId: String(form.get("id") ?? ""), nombre, precio: p.data });
  } catch (e) {
    return fallo(e);
  }
  refresh();
  return { ok: "Variante agregada." };
}

export async function agregarServicioAccion(_: EstadoCatalogo, form: FormData): Promise<EstadoCatalogo> {
  const { profesional } = await requerirProfesional("catalogo");
  try {
    await agregarServicio(db, { profesionalId: profesional.id, conceptoId: String(form.get("conceptoId") ?? ""), indice: await indiceVigente() });
  } catch (e) {
    return fallo(e);
  }
  refresh();
  return { ok: "Servicio agregado: ponle precio." };
}

export async function confirmarServicioAccion(_: EstadoCatalogo, form: FormData): Promise<EstadoCatalogo> {
  const { usuario, profesional } = await requerirProfesional("catalogo");
  try {
    await confirmarServicio(db, {
      profesionalId: profesional.id,
      conceptoPersonalId: String(form.get("id") ?? ""),
      campo: String(form.get("campo") ?? ""),
      valor: String(form.get("valor") ?? ""),
      indice: await indiceVigente(),
      quien: usuario.email,
    });
  } catch (e) {
    return fallo(e);
  }
  refresh();
  return { ok: "Guardado. No te lo volvemos a preguntar." };
}

export async function pedirConceptoAccion(_: EstadoCatalogo, form: FormData): Promise<EstadoCatalogo> {
  const { profesional } = await requerirProfesional("catalogo");
  const descripcion = String(form.get("descripcion") ?? "").trim();
  if (descripcion.length < 4) return { error: "Describe en pocas palabras qué cobras." };
  const tipo = form.get("tipo") === "PRODUCTO" ? "PRODUCTO" : "SERVICIO";
  await pedirConceptoNuevo(db, { profesionalId: profesional.id, descripcion, tipo });
  refresh();
  return { ok: "Se lo pasamos a Fissa: te avisamos cuando esté en tu catálogo." };
}

/** Cambiar una respuesta que abrió un expediente: se cierra el expediente y se vuelve a preguntar. */
export async function cambiarRespuestaAccion(_: EstadoCatalogo, form: FormData): Promise<EstadoCatalogo> {
  const { usuario, profesional } = await requerirProfesional("catalogo");
  await cambiarRespuesta(db, { profesionalId: profesional.id, conceptoPersonalId: String(form.get("id") ?? ""), quien: usuario.email });
  refresh();
  return { ok: "Listo: contesta otra vez." };
}
