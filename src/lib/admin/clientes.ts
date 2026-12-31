// Panel de administración de fissa: clientes con su estado de pago y timbres, pagos registrados a mano
// (al lanzar se cobra por transferencia), pruebas extendidas y respuestas a los mensajes de Ayuda.
import type { PrismaClient } from "@/generated/prisma/client";
import { estadoCuenta, finDePrueba, inicioDelDia, montoMensual, periodoDe, periodoValido, PLAN, type EstadoCuenta } from "@/lib/plan";
import { timbresDelPeriodo } from "@/lib/plan-datos";

export type Cliente = {
  id: string;
  nombre: string;
  profesion: string;
  rfc: string | null;
  email: string | null;
  creado: Date;
  estado: EstadoCuenta;
  monto: number;
  usuarios: number;
  timbres: number;
  ultimoPago: string | null;
  facturas: number;
};

export async function listaClientes(db: PrismaClient, ahora = new Date()): Promise<Cliente[]> {
  const [profesionales, timbres] = await Promise.all([
    db.profesional.findMany({
      orderBy: { creado: "desc" },
      take: 500,
      select: {
        id: true,
        nombre: true,
        profesion: true,
        rfc: true,
        creado: true,
        pruebaHasta: true,
        suscripciones: { where: { pagado: true }, select: { periodo: true, pagado: true }, orderBy: { periodo: "desc" } },
        usuarios: { select: { email: true, rol: true, activo: true } },
        _count: { select: { facturas: true } },
      },
    }),
    timbresDelPeriodo(db, periodoDe(ahora)),
  ]);
  return profesionales.map((p) => {
    const activos = p.usuarios.filter((u) => u.activo);
    return {
      id: p.id,
      nombre: p.nombre,
      profesion: p.profesion,
      rfc: p.rfc,
      email: p.usuarios.find((u) => u.rol === "DUENO")?.email ?? null,
      creado: p.creado,
      estado: estadoCuenta({ creado: p.creado, pruebaHasta: p.pruebaHasta, pagos: p.suscripciones }, ahora),
      monto: montoMensual(activos.filter((u) => u.rol === "PROFESIONAL_ADICIONAL").length),
      usuarios: activos.length,
      timbres: timbres.get(p.id) ?? 0,
      ultimoPago: p.suscripciones[0]?.periodo ?? null,
      facturas: p._count.facturas,
    };
  });
}

/** Cifras de arriba del panel: cuántos clientes en cada estado, lo cobrado del mes y los timbres con su costo. */
export async function cifrasAdmin(db: PrismaClient, clientes: Cliente[], ahora = new Date()) {
  const periodo = periodoDe(ahora);
  const cobrado = await db.suscripcion.aggregate({ where: { pagado: true, periodo }, _sum: { monto: true } });
  const timbres = clientes.reduce((s, c) => s + c.timbres, 0);
  const cuenta = (e: EstadoCuenta["estado"]) => clientes.filter((c) => c.estado.estado === e).length;
  return {
    periodo,
    clientes: clientes.length,
    activos: cuenta("ACTIVA"),
    prueba: cuenta("PRUEBA"),
    porPagar: cuenta("POR_PAGAR"),
    vencidas: cuenta("VENCIDA"),
    cobrado: Number(cobrado._sum.monto ?? 0),
    timbres,
    costoTimbres: Math.round(timbres * PLAN.costoTimbre * 100) / 100,
    sobreUsoJusto: clientes.filter((c) => c.timbres > PLAN.usoJusto).length,
  };
}

export type DatosPago = { profesionalId: string; periodo: string; monto: number; fechaPago: Date; referencia?: string | null; nota?: string | null; registradoPor: string; avisoId?: string | null };

/**
 * Registra (o corrige) el pago de un mes. Si viene de un aviso del cliente, el aviso queda respondido.
 * Devuelve el correo del dueño para avisarle.
 */
export async function registrarPago(db: PrismaClient, d: DatosPago) {
  if (!periodoValido(d.periodo)) throw new Error("El mes no es válido.");
  if (!Number.isFinite(d.monto) || d.monto < 0 || d.monto > 100_000) throw new Error("El monto no es válido.");
  const p = await db.profesional.findUnique({ where: { id: d.profesionalId }, select: { usuarios: { where: { rol: "DUENO" }, select: { email: true, nombre: true }, take: 1 } } });
  if (!p) throw new Error("Ese cliente no existe.");
  const datos = { monto: d.monto, pagado: true, fechaPago: d.fechaPago, referencia: d.referencia?.trim() || null, nota: d.nota?.trim() || null, registradoPor: d.registradoPor };
  await db.$transaction(async (tx) => {
    await tx.suscripcion.upsert({
      where: { profesionalId_periodo: { profesionalId: d.profesionalId, periodo: d.periodo } },
      create: { profesionalId: d.profesionalId, periodo: d.periodo, ...datos },
      update: datos,
    });
    if (d.avisoId) {
      await tx.mensajeAyuda.updateMany({
        where: { id: d.avisoId, profesionalId: d.profesionalId, tema: "pago", estado: "ABIERTO" },
        data: { estado: "RESPONDIDO", respuesta: "Confirmamos tu pago. ¡Gracias!", respondidoPor: d.registradoPor, respondido: new Date() },
      });
    }
  });
  return p.usuarios[0] ?? null;
}

/** Quita un pago registrado por error. */
export async function quitarPago(db: PrismaClient, profesionalId: string, periodo: string) {
  const r = await db.suscripcion.deleteMany({ where: { profesionalId, periodo } });
  return r.count === 1;
}

/** Extiende la prueba gratis N días desde hoy o desde su fin, lo que sea más tarde. */
export async function extenderPrueba(db: PrismaClient, profesionalId: string, dias: number, ahora = new Date()) {
  if (!Number.isInteger(dias) || dias < 1 || dias > 90) throw new Error("Extiende entre 1 y 90 días.");
  const p = await db.profesional.findUniqueOrThrow({ where: { id: profesionalId }, select: { pruebaHasta: true, creado: true } });
  const fin = p.pruebaHasta ?? finDePrueba(p.creado);
  // Desde hoy, el día de hoy cuenta completo: la prueba acaba a medianoche como siempre
  const desde = fin > ahora ? fin : new Date(inicioDelDia(ahora).getTime() + 86_400_000);
  const pruebaHasta = inicioDelDia(new Date(desde.getTime() + dias * 86_400_000));
  await db.profesional.update({ where: { id: profesionalId }, data: { pruebaHasta } });
  return pruebaHasta;
}

/** Responde un mensaje de Ayuda. Devuelve a quién avisarle. */
export async function responderMensaje(db: PrismaClient, a: { id: string; respuesta: string; por: string }) {
  const respuesta = a.respuesta.trim();
  if (respuesta.length < 2) throw new Error("Escribe la respuesta.");
  const m = await db.mensajeAyuda.findUnique({ where: { id: a.id }, select: { usuarioEmail: true, asunto: true, estado: true } });
  if (!m) throw new Error("Ese mensaje no existe.");
  await db.mensajeAyuda.update({ where: { id: a.id }, data: { estado: "RESPONDIDO", respuesta, respondidoPor: a.por, respondido: new Date() } });
  return { para: m.usuarioEmail, asunto: m.asunto };
}
