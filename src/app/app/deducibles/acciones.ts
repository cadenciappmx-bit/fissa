"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pacientesConDeducibles } from "@/lib/resumen/datos";
import { enlaceDeducibles, enviarDeduciblesPorCorreo } from "@/lib/resumen/envios";

export type EstadoDeducibles = { ok?: string; error?: string };

const anioValido = z.coerce.number().int().min(2022).max(2100);

export async function mandarDeducibles(_: EstadoDeducibles, form: FormData): Promise<EstadoDeducibles> {
  const { profesional } = await requerirProfesional("pacientes");
  const d = z
    .object({ pacienteId: z.string().min(1), anio: anioValido, correo: z.string().trim().toLowerCase().email("Escribe un correo válido.") })
    .safeParse({ pacienteId: form.get("pacienteId"), anio: form.get("anio"), correo: form.get("correo") ?? "" });
  if (!d.success) return { error: d.error.issues[0]?.message ?? "Revisa el correo." };
  const r = await enviarDeduciblesPorCorreo(profesional.id, d.data.pacienteId, d.data.anio, d.data.correo);
  if (!r.ok) return { error: r.error };
  // Si el paciente no tenía correo guardado, se le queda este.
  await db.paciente.updateMany({ where: { id: d.data.pacienteId, profesionalId: profesional.id, email: null }, data: { email: d.data.correo } });
  refresh();
  return { ok: `Listo: se lo mandamos a ${r.para}.` };
}

/** Manda la lista a cada paciente con correo que aún no la recibió ese año. */
export async function mandarATodos(_: EstadoDeducibles, form: FormData): Promise<EstadoDeducibles> {
  const { profesional } = await requerirProfesional("pacientes");
  const anio = anioValido.safeParse(form.get("anio"));
  if (!anio.success) return { error: "Año no válido." };
  const pendientes = (await pacientesConDeducibles(db, profesional.id, anio.data)).filter((p) => p.email && !p.envio?.correoEnviado);
  if (!pendientes.length) return { ok: "No queda nadie con correo por mandar." };
  let enviados = 0;
  const fallas: string[] = [];
  for (const p of pendientes) {
    const r = await enviarDeduciblesPorCorreo(profesional.id, p.pacienteId, anio.data, p.email!);
    if (r.ok) enviados++;
    else fallas.push(p.nombre);
  }
  refresh();
  if (fallas.length) return { error: `Se mandaron ${enviados}. No se pudo con: ${fallas.join(", ")}.` };
  return { ok: `Listo: se mandó a ${enviados} ${enviados === 1 ? "paciente" : "pacientes"}.` };
}

export async function renovarEnlaceDeducibles(_: EstadoDeducibles, form: FormData): Promise<EstadoDeducibles> {
  const { profesional } = await requerirProfesional("pacientes");
  const pacienteId = String(form.get("pacienteId") ?? "");
  const anio = anioValido.safeParse(form.get("anio"));
  const paciente = await db.paciente.findFirst({ where: { id: pacienteId, profesionalId: profesional.id }, select: { id: true } });
  if (!paciente || !anio.success) return { error: "No encontramos a ese paciente." };
  await enlaceDeducibles(profesional.id, paciente.id, anio.data, { renovar: true });
  refresh();
  return { ok: "Link nuevo listo. El anterior ya no funciona." };
}
