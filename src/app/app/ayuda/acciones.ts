"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";

export type EstadoMensaje = { ok?: string; error?: string };

const esquema = z.object({
  asunto: z.string().trim().min(3, "Escribe de qué se trata.").max(120, "El asunto es muy largo."),
  mensaje: z.string().trim().min(10, "Cuéntanos un poco más para poder ayudarte.").max(4000, "El mensaje es muy largo: resúmelo un poco."),
  pagina: z.string().max(200).optional(),
});

/** «Escríbenos»: lo lee administración de fissa y la respuesta aparece en Ayuda (y llega por correo). */
export async function escribirnos(_: EstadoMensaje, form: FormData): Promise<EstadoMensaje> {
  const { usuario, profesional } = await requerirProfesional();
  const d = esquema.safeParse(Object.fromEntries(form));
  if (!d.success) return { error: d.error.issues[0]?.message };
  const hoy = await db.mensajeAyuda.count({ where: { usuarioId: usuario.id, creado: { gte: new Date(Date.now() - 86_400_000) } } });
  if (hoy >= 10) return { error: "Ya nos escribiste varias veces hoy: en cuanto respondamos lo verás aquí." };
  await db.mensajeAyuda.create({
    data: { profesionalId: profesional.id, usuarioId: usuario.id, usuarioEmail: usuario.email, asunto: d.data.asunto, mensaje: d.data.mensaje, pagina: d.data.pagina || null },
  });
  refresh();
  return { ok: "Recibimos tu mensaje. Te respondemos en un día hábil, aquí y en tu correo." };
}
