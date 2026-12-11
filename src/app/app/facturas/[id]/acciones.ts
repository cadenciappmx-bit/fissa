"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { enlaceDescarga, enviarFacturaPorCorreo } from "@/lib/facturacion/entregar";

export type EstadoEntrega = { ok?: string; error?: string };

async function facturaTimbrada(id: string) {
  const { profesional } = await requerirProfesional("facturar");
  return db.factura.findFirst({
    where: { id, profesionalId: profesional.id, estado: "TIMBRADA" },
    select: { id: true, pacienteId: true, paciente: { select: { email: true } } },
  });
}

export async function mandarPorCorreo(_: EstadoEntrega, form: FormData): Promise<EstadoEntrega> {
  const f = await facturaTimbrada(String(form.get("id") ?? ""));
  if (!f) return { error: "No encontramos esa factura timbrada." };
  const correo = z.email().safeParse(String(form.get("correo") ?? "").trim().toLowerCase());
  if (!correo.success) return { error: "Revisa el correo: no parece válido." };
  const r = await enviarFacturaPorCorreo(f.id, correo.data);
  if (!r.ok) return { error: r.error };
  // Si el paciente no tenía correo, se le guarda para la próxima.
  if (f.pacienteId && !f.paciente?.email) await db.paciente.update({ where: { id: f.pacienteId }, data: { email: correo.data } });
  refresh();
  return { ok: `Listo, se mandó a ${correo.data}.` };
}

export async function renovarDescarga(_: EstadoEntrega, form: FormData): Promise<EstadoEntrega> {
  const f = await facturaTimbrada(String(form.get("id") ?? ""));
  if (!f) return { error: "No encontramos esa factura timbrada." };
  await enlaceDescarga(f.id, { renovar: true });
  refresh();
  return { ok: "Link nuevo listo. El anterior ya no funciona." };
}
