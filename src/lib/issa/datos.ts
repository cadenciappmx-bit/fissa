import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { PrismaClient } from "@/generated/prisma/client";
import type { Mes } from "@/lib/meses";
import type { Facturado } from "./respuestas";

/** Lo facturado en un mes con la misma regla que Inicio: facturas y globales timbradas, por fecha de timbrado. */
export async function facturadoDelMes(db: PrismaClient, profesionalId: string, mes: Mes): Promise<Facturado> {
  const enMes = { profesionalId, estado: "TIMBRADA" as const, timbrada: { gte: mes.inicio, lt: mes.fin } };
  const [facturas, globales] = await Promise.all([
    db.factura.findMany({ where: enMes, select: { total: true, consultorio: { select: { nombre: true } } } }),
    db.facturaGlobal.findMany({ where: enMes, select: { total: true, consultorio: { select: { nombre: true } } } }),
  ]);
  const todas = [...facturas, ...globales];
  const grupos = new Map<string, { nombre: string; total: number; facturas: number }>();
  for (const f of todas) {
    const g = grupos.get(f.consultorio.nombre) ?? { nombre: f.consultorio.nombre, total: 0, facturas: 0 };
    g.total += Number(f.total);
    g.facturas++;
    grupos.set(g.nombre, g);
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    total: r2(todas.reduce((s, f) => s + Number(f.total), 0)),
    facturas: todas.length,
    porConsultorio: [...grupos.values()].map((g) => ({ ...g, total: r2(g.total) })).sort((a, b) => b.total - a.total),
  };
}

let texto: Promise<string> | null = null;

/** El documento de conocimiento, leído una vez por proceso. */
export function documentoDeConocimiento(): Promise<string> {
  texto ??= readFile(join(process.cwd(), "docs", "conocimiento-fissa.md"), "utf8");
  return texto;
}
