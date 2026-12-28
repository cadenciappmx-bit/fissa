"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";

export type EstadoGastos = { ok?: string; error?: string };

const monto = z
  .string()
  .transform((v) => v.replace(/[$,\s]/g, ""))
  .refine((v) => v === "" || /^\d+(\.\d{1,2})?$/.test(v), "Escribe una cantidad en pesos, sin signos.")
  .transform((v) => (v === "" ? 0 : Number(v)))
  .refine((v) => v <= 10_000_000, "Esa cantidad es muy alta: revísala.");

const esquema = z.object({ mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), subtotal: monto, iva: monto });

/** Guarda los otros gastos con factura del mes (los que no se subieron como XML de compra). */
export async function guardarGastos(_: EstadoGastos, form: FormData): Promise<EstadoGastos> {
  const { profesional } = await requerirProfesional("resumen");
  const d = esquema.safeParse({ mes: form.get("mes") ?? "", subtotal: String(form.get("subtotal") ?? ""), iva: String(form.get("iva") ?? "") });
  if (!d.success) return { error: d.error.issues[0]?.message ?? "Revisa las cantidades." };
  const [anio, mes] = d.data.mes.split("-").map(Number);
  if (d.data.iva > d.data.subtotal) return { error: "El IVA no puede ser mayor que el gasto." };
  if (d.data.subtotal === 0 && d.data.iva === 0) {
    await db.gastoMes.deleteMany({ where: { profesionalId: profesional.id, anio, mes } });
  } else {
    await db.gastoMes.upsert({
      where: { profesionalId_anio_mes: { profesionalId: profesional.id, anio, mes } },
      create: { profesionalId: profesional.id, anio, mes, subtotal: d.data.subtotal, iva: d.data.iva },
      update: { subtotal: d.data.subtotal, iva: d.data.iva },
    });
  }
  refresh();
  return { ok: "Gastos guardados: el estimado ya los toma en cuenta." };
}
