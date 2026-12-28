// Límite de intentos al entrar y al pedir un link de recuperación, y los links de recuperación de contraseña.
// Sin "server-only" para poder probarlo con la base de pruebas; se usa solo desde acciones del servidor.
import { createHash, createHmac, randomBytes } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";

const MIN = 60_000;

/** Cuántos intentos se permiten y en cuánto tiempo, por correo y por dirección IP. */
export const LIMITES = {
  entrar: { correo: { maximo: 5, ventanaMin: 15 }, ip: { maximo: 30, ventanaMin: 15 } },
  recuperar: { correo: { maximo: 3, ventanaMin: 60 }, ip: { maximo: 10, ventanaMin: 60 } },
} as const;
export type TipoIntento = keyof typeof LIMITES;

/** Vigencia del link para recuperar la contraseña. */
export const VIGENCIA_RECUPERACION_MIN = 60;

/** Huella del correo o de la IP: con ella se cuentan los intentos sin guardar el dato. */
export function huella(campo: "correo" | "ip", valor: string): string {
  const secreto = process.env.SESSION_SECRET;
  if (!secreto) throw new Error("Falta SESSION_SECRET");
  return createHmac("sha256", secreto).update(`${campo}:${valor.trim().toLowerCase()}`).digest("base64url");
}

type Claves = { correo: string; ip: string };
const clavesDe = (c: Claves) => ({ correo: huella("correo", c.correo), ip: huella("ip", c.ip) });

/**
 * Si ya se pasó del límite, cuántos minutos faltan para poder intentar de nuevo (y por qué); si no, null.
 * Cuenta los intentos guardados dentro de la ventana; se libera cuando el más viejo de ellos sale de la ventana.
 */
export async function esperaPorIntentos(db: PrismaClient, tipo: TipoIntento, c: Claves, ahora = new Date()): Promise<{ minutos: number; por: "correo" | "ip" } | null> {
  const claves = clavesDe(c);
  for (const por of ["correo", "ip"] as const) {
    const { maximo, ventanaMin } = LIMITES[tipo][por];
    const desde = new Date(ahora.getTime() - ventanaMin * MIN);
    const recientes = await db.intentoAcceso.findMany({
      where: { tipo, clave: claves[por], creado: { gt: desde } },
      orderBy: { creado: "desc" },
      take: maximo,
      select: { creado: true },
    });
    if (recientes.length >= maximo) {
      const libre = recientes[maximo - 1].creado.getTime() + ventanaMin * MIN;
      return { minutos: Math.max(1, Math.ceil((libre - ahora.getTime()) / MIN)), por };
    }
  }
  return null;
}

/** Guarda un intento (de entrar con contraseña equivocada o de pedir un link) y borra los de hace más de un día. */
export async function registrarIntento(db: PrismaClient, tipo: TipoIntento, c: Claves, ahora = new Date()) {
  const claves = clavesDe(c);
  await db.intentoAcceso.createMany({
    data: [
      { tipo, clave: claves.correo, creado: ahora },
      { tipo, clave: claves.ip, creado: ahora },
    ],
  });
  await db.intentoAcceso.deleteMany({ where: { creado: { lt: new Date(ahora.getTime() - 24 * 60 * MIN) } } });
}

/** Al entrar bien, se olvidan los intentos fallidos de ese correo (los de la IP se quedan). */
export async function olvidarIntentos(db: PrismaClient, tipo: TipoIntento, correo: string) {
  await db.intentoAcceso.deleteMany({ where: { tipo, clave: huella("correo", correo) } });
}

export const minutosEnPalabras = (m: number) => (m === 1 ? "1 minuto" : `${m} minutos`);

// ── Links de recuperación ──

const hashDe = (token: string) => createHash("sha256").update(token).digest("hex");

/** Crea un link nuevo para el usuario y anula los que tuviera sin usar. Devuelve el token (solo va en el correo). */
export async function crearRecuperacion(db: PrismaClient, usuarioId: string, ahora = new Date()): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.$transaction([
    db.recuperacionContrasena.updateMany({ where: { usuarioId, usado: null }, data: { usado: ahora } }),
    db.recuperacionContrasena.create({
      data: { usuarioId, tokenHash: hashDe(token), vence: new Date(ahora.getTime() + VIGENCIA_RECUPERACION_MIN * MIN), creado: ahora },
    }),
  ]);
  return token;
}

export type EstadoRecuperacion = "vigente" | "vencida" | "usada" | "no-existe";

export async function buscarRecuperacion(db: PrismaClient, token: string, ahora = new Date()) {
  const r = await db.recuperacionContrasena.findUnique({
    where: { tokenHash: hashDe(token) },
    include: { usuario: { select: { id: true, email: true, nombre: true, activo: true } } },
  });
  const estado: EstadoRecuperacion = !r || !r.usuario.activo ? "no-existe" : r.usado ? "usada" : r.vence <= ahora ? "vencida" : "vigente";
  return { estado, recuperacion: estado === "vigente" ? r : null };
}

/**
 * Cambia la contraseña con un link vigente: lo marca como usado (una sola vez, aunque lleguen dos peticiones juntas),
 * anula los demás y sube la versión de sesión para cerrar las sesiones abiertas en otros aparatos.
 */
export async function usarRecuperacion(db: PrismaClient, token: string, passwordHash: string, ahora = new Date()): Promise<{ ok: true; usuarioId: string } | { ok: false }> {
  return db.$transaction(async (tx) => {
    const r = await tx.recuperacionContrasena.findUnique({ where: { tokenHash: hashDe(token) }, include: { usuario: { select: { activo: true } } } });
    if (!r || !r.usuario.activo || r.vence <= ahora) return { ok: false as const };
    const tomado = await tx.recuperacionContrasena.updateMany({ where: { id: r.id, usado: null }, data: { usado: ahora } });
    if (tomado.count === 0) return { ok: false as const };
    await tx.recuperacionContrasena.updateMany({ where: { usuarioId: r.usuarioId, usado: null }, data: { usado: ahora } });
    await tx.usuario.update({ where: { id: r.usuarioId }, data: { passwordHash, sesionVersion: { increment: 1 } } });
    return { ok: true as const, usuarioId: r.usuarioId };
  });
}
