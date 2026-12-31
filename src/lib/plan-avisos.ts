// Correos de la prueba gratis: bienvenida, la última semana, el último día y cuando termina.
// Aquí se decide a quién le toca cuál y qué dice; el envío (SMTP) está en plan-correos.ts y lo hace la tarea
// diaria /api/cron/prueba (9:10 del centro).
// Cada aviso se manda una sola vez por fecha de fin: si administración extiende la prueba, vuelven a tocar.
import type { PrismaClient } from "@/generated/prisma/client";
import { fechaCorta } from "./fechas";
import { PLAN, estadoCuenta, ultimoDia } from "./plan";

export type TipoAviso = "7" | "1" | "fin";

export type AvisoPendiente = { profesionalId: string; para: string; nombre: string; tipo: TipoAviso; clave: string; dias: number; hasta: Date };

const DIA = 86_400_000;

/** La clave que se guarda en Profesional.avisosPrueba: tipo y el día en que termina la prueba. */
export function claveAviso(tipo: TipoAviso, finPrueba: Date): string {
  return `${tipo}:${finPrueba.toISOString().slice(0, 10)}`;
}

/** Qué aviso le toca hoy a una cuenta (o ninguno). Solo a quien nunca ha pagado: los clientes no reciben estos. */
export function avisoQueToca(c: { creado: Date; pruebaHasta: Date | null; pagos: { periodo: string; pagado: boolean }[] }, ahora: Date): { tipo: TipoAviso; dias: number; hasta: Date } | null {
  if (!c.pruebaHasta || c.pagos.some((p) => p.pagado)) return null;
  const e = estadoCuenta(c, ahora);
  if (e.estado === "PRUEBA" && e.dias === 1) return { tipo: "1", dias: 1, hasta: e.hasta };
  if (e.estado === "PRUEBA" && e.dias <= PLAN.avisoPruebaDias) return { tipo: "7", dias: e.dias, hasta: e.hasta };
  // El de «terminó» solo los primeros 3 días: si la tarea no corrió, no llega semanas después
  if (e.estado === "VENCIDA" && e.finDePrueba && ahora.getTime() - c.pruebaHasta.getTime() < 3 * DIA) return { tipo: "fin", dias: 0, hasta: c.pruebaHasta };
  return null;
}

/** Las cuentas a las que hoy les toca un aviso que todavía no se les mandó, con el correo de la titular. */
export async function avisosPendientes(db: PrismaClient, ahora = new Date()): Promise<AvisoPendiente[]> {
  const cuentas = await db.profesional.findMany({
    where: { pruebaHasta: { gte: new Date(ahora.getTime() - 3 * DIA), lte: new Date(ahora.getTime() + (PLAN.avisoPruebaDias + 1) * DIA) } },
    select: {
      id: true,
      nombre: true,
      creado: true,
      pruebaHasta: true,
      avisosPrueba: true,
      suscripciones: { where: { pagado: true }, select: { periodo: true, pagado: true } },
      usuarios: { where: { rol: "DUENO", activo: true }, select: { email: true, nombre: true }, take: 1 },
    },
  });
  const pendientes: AvisoPendiente[] = [];
  for (const c of cuentas) {
    const dueno = c.usuarios[0];
    const toca = avisoQueToca({ creado: c.creado, pruebaHasta: c.pruebaHasta, pagos: c.suscripciones }, ahora);
    if (!dueno || !toca) continue;
    const clave = claveAviso(toca.tipo, c.pruebaHasta!);
    if (c.avisosPrueba.includes(clave)) continue;
    pendientes.push({ profesionalId: c.id, para: dueno.email, nombre: dueno.nombre, tipo: toca.tipo, clave, dias: toca.dias, hasta: toca.hasta });
  }
  return pendientes;
}

/** Anota que el aviso ya se mandó (solo después de que el correo salió bien). */
export async function marcarAviso(db: PrismaClient, profesionalId: string, clave: string) {
  await db.profesional.update({ where: { id: profesionalId }, data: { avisosPrueba: { push: clave } } });
}

export type TextoCorreo = { asunto: string; saludo: string; parrafos: string[]; boton: { texto: string; ruta: string }; nota?: string };

const NOTA = "Si tienes dudas, escríbenos desde Ayuda en tu panel. La ayuda de fissa no sustituye a un contador.";

/** Lo que dice cada correo de la prueba. Solo el costo del plan ($199), sin hablar de IVA. */
export function textoAviso(tipo: TipoAviso | "bienvenida", a: { nombre: string; dias: number; hasta: Date }): TextoCorreo {
  const fecha = fechaCorta(ultimoDia(a.hasta));
  const saludo = `Hola ${a.nombre.split(" ")[0]},`;
  const precio = `$${PLAN.precio}`;
  if (tipo === "bienvenida") {
    return {
      asunto: "Tu prueba gratis de fissa ya empezó",
      saludo,
      parrafos: [
        `Ya tienes tu cuenta. Tu prueba gratis dura ${PLAN.pruebaDias} días, hasta el ${fecha}, incluye hasta ${PLAN.limitePrueba} facturas y no te pedimos tarjeta.`,
        "Para hacer tu primera factura termina tu alta: tu profesión y tus precios, tu consultorio y tus sellos digitales. Toma unos minutos.",
        `Cuando termine la prueba, el plan cuesta ${precio} al mes con facturas ilimitadas. Te avisamos antes.`,
      ],
      boton: { texto: "Terminar mi alta", ruta: "/app/alta" },
      nota: NOTA,
    };
  }
  if (tipo === "7") {
    return {
      asunto: `Te quedan ${a.dias} días de prueba gratis en fissa`,
      saludo,
      parrafos: [
        `Tu prueba gratis termina el ${fecha}.`,
        `Para seguir facturando después, el plan cuesta ${precio} al mes con facturas ilimitadas. Se paga por transferencia: en Configuración ves los datos y nos avisas con la referencia.`,
      ],
      boton: { texto: "Ver mi plan", ruta: "/app/configuracion#plan" },
      nota: NOTA,
    };
  }
  if (tipo === "1") {
    return {
      asunto: "Hoy es tu último día de prueba gratis en fissa",
      saludo,
      parrafos: [
        "Hoy termina tu prueba gratis. Desde mañana ya no podrás hacer facturas nuevas hasta que pagues tu primer mes.",
        `El plan cuesta ${precio} al mes con facturas ilimitadas. Tu cuenta y tus datos se quedan: no borramos nada.`,
      ],
      boton: { texto: "Ver cómo pagar", ruta: "/app/configuracion#plan" },
      nota: NOTA,
    };
  }
  return {
    asunto: "Tu prueba gratis de fissa terminó",
    saludo,
    parrafos: [
      `Tu prueba gratis terminó el ${fecha}. Ya no puedes hacer facturas nuevas, pero no borramos nada: puedes entrar, descargar tus facturas y cancelar.`,
      `Para volver a facturar, paga tu primer mes de ${precio} por transferencia y avísanos con la referencia en Configuración. En cuanto lo confirmemos, sigues donde te quedaste.`,
    ],
    boton: { texto: "Ver cómo pagar", ruta: "/app/configuracion#plan" },
    nota: NOTA,
  };
}
