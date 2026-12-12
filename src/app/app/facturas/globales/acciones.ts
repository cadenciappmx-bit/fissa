"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { generarGlobalesPendientes, timbrarGlobal } from "@/lib/facturacion/global";

export type EstadoGlobal = { ok?: string; error?: string };

export async function cambiarPeriodicidad(_: EstadoGlobal, form: FormData): Promise<EstadoGlobal> {
  const { profesional } = await requerirProfesional("configuracion");
  const p = z.enum(["DIARIA", "SEMANAL", "QUINCENAL", "MENSUAL"]).safeParse(form.get("periodicidad"));
  if (!p.success) return { error: "Elige cada cuánto." };
  await db.profesional.update({ where: { id: profesional.id }, data: { periodicidadGlobal: p.data } });
  refresh();
  return { ok: "Guardado. Aplica a las ventas que aún no entran en una factura global." };
}

/** Timbra ya las globales de periodos cerrados, incluidas las que fallaron antes. */
export async function timbrarGlobalesAhora(_: EstadoGlobal, form: FormData): Promise<EstadoGlobal> {
  const { profesional } = await requerirProfesional("facturar");
  const id = String(form.get("id") ?? "");
  if (id) {
    const g = await db.facturaGlobal.findFirst({ where: { id, profesionalId: profesional.id, estado: "ABIERTA" }, select: { id: true } });
    if (!g) return { error: "Esa factura global ya no está por timbrar." };
    const r = await timbrarGlobal(g.id);
    refresh();
    return r.ok ? { ok: "Factura global timbrada." } : { error: r.error };
  }
  const r = await generarGlobalesPendientes({ profesionalId: profesional.id, reintentar: true });
  refresh();
  if (r.errores.length) return { error: r.errores[0] };
  return { ok: r.timbradas ? `Listo: ${r.timbradas === 1 ? "se timbró 1 factura global" : `se timbraron ${r.timbradas} facturas globales`}.` : "No había periodos cerrados por timbrar." };
}
