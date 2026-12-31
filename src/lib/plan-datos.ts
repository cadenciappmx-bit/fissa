// Datos del plan leídos de la base: estado de la cuenta, profesionales adicionales y timbres usados.
import type { PrismaClient } from "@/generated/prisma/client";
import { anclaDe, estadoCuenta, finDePrueba, limitesPeriodo, montoMensual, periodoDe, type EstadoCuenta } from "./plan";

/** Timbres por profesional en un mes: facturas (aunque después se cancelen), globales y complementos de pago. */
export async function timbresDelPeriodo(db: PrismaClient, periodo: string, profesionalId?: string): Promise<Map<string, number>> {
  const { inicio, fin } = limitesPeriodo(periodo);
  const filtro = profesionalId ? { profesionalId } : {};
  const [facturas, globales, pagos] = await Promise.all([
    db.factura.groupBy({ by: ["profesionalId"], where: { ...filtro, timbrada: { gte: inicio, lt: fin } }, _count: true }),
    db.facturaGlobal.groupBy({ by: ["profesionalId"], where: { ...filtro, timbrada: { gte: inicio, lt: fin } }, _count: true }),
    db.pago.findMany({
      where: { timbrado: { gte: inicio, lt: fin }, uuidComplemento: { not: null }, ...(profesionalId ? { factura: { profesionalId } } : {}) },
      select: { factura: { select: { profesionalId: true } } },
    }),
  ]);
  const total = new Map<string, number>();
  const sumar = (id: string, n: number) => total.set(id, (total.get(id) ?? 0) + n);
  for (const f of facturas) sumar(f.profesionalId, f._count);
  for (const g of globales) sumar(g.profesionalId, g._count);
  for (const p of pagos) sumar(p.factura.profesionalId, 1);
  return total;
}

export type Cuenta = {
  estado: EstadoCuenta;
  adicionales: number;
  monto: number;
  timbres: number;
  pagos: { periodo: string; monto: number; fechaPago: Date | null; referencia: string | null }[];
};

/** Todo lo del plan de una cuenta. */
export async function cuentaDe(db: PrismaClient, profesionalId: string, ahora = new Date()): Promise<Cuenta> {
  const [p, adicionales, timbres] = await Promise.all([
    db.profesional.findUniqueOrThrow({
      where: { id: profesionalId },
      select: { creado: true, pruebaHasta: true, suscripciones: { orderBy: { periodo: "desc" }, select: { periodo: true, pagado: true, monto: true, fechaPago: true, referencia: true } } },
    }),
    db.usuario.count({ where: { profesionalId, rol: "PROFESIONAL_ADICIONAL", activo: true } }),
    timbresDelPeriodo(db, periodoDe(ahora), profesionalId),
  ]);
  return {
    estado: estadoCuenta({ creado: p.creado, pruebaHasta: p.pruebaHasta, pagos: p.suscripciones }, ahora),
    adicionales,
    monto: montoMensual(adicionales),
    timbres: timbres.get(profesionalId) ?? 0,
    pagos: p.suscripciones.filter((s) => s.pagado).map((s) => ({ periodo: s.periodo, monto: Number(s.monto), fechaPago: s.fechaPago, referencia: s.referencia })),
  };
}

/** ¿Puede hacer facturas nuevas? Solo se frena cuando la cuenta venció y pasó la gracia. */
export async function puedeFacturarNuevas(db: PrismaClient, profesionalId: string, ahora = new Date()): Promise<boolean> {
  const p = await db.profesional.findUniqueOrThrow({
    where: { id: profesionalId },
    select: { creado: true, pruebaHasta: true, suscripciones: { where: { pagado: true }, select: { periodo: true, pagado: true } } },
  });
  return estadoCuenta({ creado: p.creado, pruebaHasta: p.pruebaHasta, pagos: p.suscripciones }, ahora).puedeFacturar;
}

export const MENSAJE_VENCIDA = "Para hacer facturas nuevas necesitas un plan vigente: paga tu mes (en Configuración ves cómo). Tu cuenta y tus datos se quedan: puedes seguir descargando, registrando pagos de tus pacientes y cancelando.";

/** Día del mes en que empiezan los meses pagados de una cuenta (el día en que terminó su prueba). */
export async function anclaDeCuenta(db: PrismaClient, profesionalId: string): Promise<number> {
  const p = await db.profesional.findUniqueOrThrow({ where: { id: profesionalId }, select: { creado: true, pruebaHasta: true } });
  return anclaDe(p.pruebaHasta ?? finDePrueba(p.creado));
}

/** Datos para transferir el pago del plan. Se ponen al publicar (PAGO_BANCO, PAGO_CLABE, PAGO_BENEFICIARIO). */
export function datosTransferencia(): { banco: string; clabe: string; beneficiario: string } | null {
  const banco = process.env.PAGO_BANCO?.trim();
  const clabe = process.env.PAGO_CLABE?.replace(/\s/g, "");
  const beneficiario = process.env.PAGO_BENEFICIARIO?.trim();
  if (!banco || !clabe || !beneficiario || !/^\d{18}$/.test(clabe)) return null;
  return { banco, clabe, beneficiario };
}
