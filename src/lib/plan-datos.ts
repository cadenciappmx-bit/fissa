// Datos del plan leídos de la base: estado de la cuenta, profesionales adicionales y timbres usados.
import type { PrismaClient } from "@/generated/prisma/client";
import { PLAN, anclaDe, estadoCuenta, finDePrueba, limitesPeriodo, montoMensual, periodoDe, type EstadoCuenta } from "./plan";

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

/** Facturas timbradas de la cuenta, incluidas las canceladas y las globales: cada una gastó un timbre. */
export async function facturasTimbradas(db: PrismaClient, profesionalId: string): Promise<number> {
  const [facturas, globales] = await Promise.all([
    db.factura.count({ where: { profesionalId, timbrada: { not: null } } }),
    db.facturaGlobal.count({ where: { profesionalId, timbrada: { not: null } } }),
  ]);
  return facturas + globales;
}

/** RFC de pruebas que publica el SAT: lo comparten todas las cuentas de prueba, así que no cuenta como la misma persona. */
const RFC_DE_PRUEBA_SAT = new Set(["CACX7605101P8"]);

/**
 * La prueba gratis es una por persona: si una cuenta más antigua tiene el mismo RFC (que se comprueba con el sello
 * digital al darlo de alta), esta ya no tiene prueba. Devuelve esa otra cuenta.
 */
export async function cuentaAnteriorConRfc(db: PrismaClient, profesionalId: string): Promise<{ id: string; nombre: string } | null> {
  const p = await db.profesional.findUnique({ where: { id: profesionalId }, select: { rfc: true, creado: true } });
  if (!p?.rfc || RFC_DE_PRUEBA_SAT.has(p.rfc)) return null;
  return db.profesional.findFirst({
    where: { rfc: p.rfc, id: { not: profesionalId }, creado: { lt: p.creado } },
    orderBy: { creado: "asc" },
    select: { id: true, nombre: true },
  });
}

/**
 * Cuántas facturas de la prueba lleva y si su RFC ya tuvo prueba en otra cuenta. Solo aplica en la prueba y
 * mientras no haya pagado nada.
 */
export type UsoPrueba = { usadas: number; limite: number; quedan: number; rfcConPrueba: { id: string; nombre: string } | null };

export async function usoDePrueba(db: PrismaClient, profesionalId: string, e: EstadoCuenta, haPagado: boolean): Promise<UsoPrueba | null> {
  if (e.estado !== "PRUEBA" || haPagado) return null;
  const [usadas, rfcConPrueba] = await Promise.all([facturasTimbradas(db, profesionalId), cuentaAnteriorConRfc(db, profesionalId)]);
  return { usadas, limite: PLAN.limitePrueba, quedan: Math.max(0, PLAN.limitePrueba - usadas), rfcConPrueba };
}

export type Cuenta = {
  estado: EstadoCuenta;
  usoPrueba: UsoPrueba | null;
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
  const estado = estadoCuenta({ creado: p.creado, pruebaHasta: p.pruebaHasta, pagos: p.suscripciones }, ahora);
  return {
    estado,
    usoPrueba: await usoDePrueba(db, profesionalId, estado, p.suscripciones.some((s) => s.pagado)),
    adicionales,
    monto: montoMensual(adicionales),
    timbres: timbres.get(profesionalId) ?? 0,
    pagos: p.suscripciones.filter((s) => s.pagado).map((s) => ({ periodo: s.periodo, monto: Number(s.monto), fechaPago: s.fechaPago, referencia: s.referencia })),
  };
}

export type PermisoFacturar = { ok: true } | { ok: false; motivo: "SIN_PLAN" | "RFC_CON_PRUEBA" | "TOPE_PRUEBA"; mensaje: string };

/**
 * ¿Puede hacer facturas nuevas? Se frena cuando no hay plan vigente (venció y pasó la gracia, o terminó la prueba)
 * y, en la prueba gratis, si su RFC ya tuvo prueba en otra cuenta o al llegar a las 30 facturas. Rehacer una
 * factura ya timbrada no pasa por aquí.
 */
export async function permisoParaFacturar(db: PrismaClient, profesionalId: string, ahora = new Date()): Promise<PermisoFacturar> {
  const p = await db.profesional.findUniqueOrThrow({
    where: { id: profesionalId },
    select: { creado: true, pruebaHasta: true, suscripciones: { where: { pagado: true }, select: { periodo: true, pagado: true } } },
  });
  const e = estadoCuenta({ creado: p.creado, pruebaHasta: p.pruebaHasta, pagos: p.suscripciones }, ahora);
  if (!e.puedeFacturar) return { ok: false, motivo: "SIN_PLAN", mensaje: MENSAJE_VENCIDA };
  const uso = await usoDePrueba(db, profesionalId, e, p.suscripciones.length > 0);
  if (uso?.rfcConPrueba) return { ok: false, motivo: "RFC_CON_PRUEBA", mensaje: MENSAJE_RFC_CON_PRUEBA };
  if (uso && uso.quedan === 0) return { ok: false, motivo: "TOPE_PRUEBA", mensaje: MENSAJE_TOPE_PRUEBA };
  return { ok: true };
}

export async function puedeFacturarNuevas(db: PrismaClient, profesionalId: string, ahora = new Date()): Promise<boolean> {
  return (await permisoParaFacturar(db, profesionalId, ahora)).ok;
}

export const MENSAJE_VENCIDA = "Para hacer facturas nuevas necesitas un plan vigente: paga tu mes (en Configuración ves cómo). Tu cuenta y tus datos se quedan: puedes seguir descargando, registrando pagos de tus pacientes y cancelando.";

export const MENSAJE_RFC_CON_PRUEBA = `Tu RFC ya tuvo su prueba gratis en otra cuenta de fissa: la prueba es una por persona. Para facturar desde esta cuenta, paga tu primer mes de $${PLAN.precio} (en Configuración ves cómo). Si crees que es un error, escríbenos a ayuda@fissa.mx.`;

export const MENSAJE_TOPE_PRUEBA = `Ya usaste las ${PLAN.limitePrueba} facturas de tu prueba gratis. Para seguir facturando, paga tu primer mes de $${PLAN.precio} (en Configuración ves cómo). Tus pacientes, tu catálogo y tus facturas se quedan.`;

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
