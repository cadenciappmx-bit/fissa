"use server";

import { refresh } from "next/cache";
import { requerirProfesional } from "@/lib/auth";
import { verificadorConfigurado } from "@/lib/compras/cfdi-compra";
import { db } from "@/lib/db";
import { importarGastos, MAX_FACTURAS, MAX_SUBIDA, xmlDeLaSubida, type ResultadoGasto } from "@/lib/gastos/importar";

// Mis gastos: lleva montos e impuestos, así que es de quien ve el Resumen (titular y profesionales adicionales).

export type EstadoSubida = { error?: string; resultados?: ResultadoGasto[] };
export type EstadoAccion = { error?: string; ok?: string };

export async function subirGastos(_: EstadoSubida, form: FormData): Promise<EstadoSubida> {
  const { profesional: sesion } = await requerirProfesional("resumen");
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: sesion.id }, select: { id: true, rfc: true } });
  if (!profesional.rfc) return { error: "Primero registra tu RFC en tus datos fiscales: tus gastos se revisan contra él." };
  const archivos = form.getAll("archivos").filter((f): f is File => f instanceof File && f.size > 0);
  if (!archivos.length) return { error: "Elige tus XML o el ZIP que descargaste del SAT." };
  if (archivos.reduce((s, f) => s + f.size, 0) > MAX_SUBIDA) return { error: "Lo que elegiste pesa más de 9 MB. Súbelo en partes (por ejemplo, un mes a la vez)." };
  const { leidos, rechazados } = await xmlDeLaSubida(archivos);
  if (leidos.length > MAX_FACTURAS) return { error: `Sube hasta ${MAX_FACTURAS} facturas a la vez.` };
  const resultados = await importarGastos(db, { profesionalId: profesional.id, rfc: profesional.rfc, verificador: verificadorConfigurado(), archivos: leidos });
  refresh();
  return { resultados: [...resultados, ...rechazados] };
}

/** Solo una factura de la cuenta en sesión. */
async function gastoDe(id: string) {
  const { profesional } = await requerirProfesional("resumen");
  return db.compraXml.findFirst({ where: { id, profesionalId: profesional.id }, select: { id: true, origen: true, metodoPago: true, pagada: true } });
}

export async function marcarPagada(id: string, pagada: boolean): Promise<EstadoAccion> {
  const g = await gastoDe(id);
  if (!g) return { error: "Ese gasto no existe." };
  if (g.metodoPago !== "PPD") return { error: "Ese gasto ya se pagó al facturarse." };
  await db.compraXml.update({ where: { id: g.id }, data: { pagada: pagada ? new Date() : null } });
  refresh();
  return { ok: pagada ? "Listo: cuenta en este mes." : "Listo: quedó como pendiente de pago." };
}

export async function excluirGasto(id: string, excluida: boolean): Promise<EstadoAccion> {
  const g = await gastoDe(id);
  if (!g) return { error: "Ese gasto no existe." };
  await db.compraXml.update({ where: { id: g.id }, data: { excluida } });
  refresh();
  return { ok: excluida ? "Listo: ya no se suma." : "Listo: se vuelve a sumar." };
}

/** Quitar solo lo subido en Mis gastos; una compra de Mis productos tiene artículos que dependen de ella. */
export async function quitarGasto(id: string): Promise<EstadoAccion> {
  const g = await gastoDe(id);
  if (!g) return { error: "Ese gasto no existe." };
  if (g.origen !== "GASTO") return { error: "Esta compra se subió en Mis productos: márcala como «No es del consultorio» para que no se sume." };
  await db.compraXml.delete({ where: { id: g.id } });
  refresh();
  return { ok: "Listo: se quitó." };
}
