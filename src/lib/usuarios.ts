// Usuarios adicionales de una cuenta: invitaciones por link de un solo uso, alta, baja y cambio de rol.
// Las funciones reciben la base para probarlas con PostgreSQL; las acciones del servidor ponen la sesión.
import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient, Rol } from "@/generated/prisma/client";

export const VIGENCIA_INVITACION_DIAS = 7;
export const ROLES_INVITABLES = ["RECEPCION", "PROFESIONAL_ADICIONAL"] as const satisfies readonly Rol[];
export type RolInvitable = (typeof ROLES_INVITABLES)[number];
export const MAX_USUARIOS = 10; // por cuenta, contando invitaciones pendientes

export const hashInvitacion = (token: string) => createHash("sha256").update(token).digest("hex");

export type ResultadoInvitar = { ok: true; token: string; invitacionId: string } | { ok: false; error: string };

/** Crea la invitación. Devuelve el token en claro una sola vez (para el correo y para copiarlo). */
export async function invitarUsuario(
  db: PrismaClient,
  a: { profesionalId: string; email: string; nombre: string; rol: RolInvitable; invitadoPor: string; cifrar: (t: string) => string; ahora?: Date },
): Promise<ResultadoInvitar> {
  const ahora = a.ahora ?? new Date();
  const email = a.email.trim().toLowerCase();
  if (await db.usuario.findUnique({ where: { email }, select: { id: true } })) {
    return { ok: false, error: "Ese correo ya tiene una cuenta en fissa. Usa otro correo para este usuario." };
  }
  const [usuarios, pendientes] = await Promise.all([
    db.usuario.count({ where: { profesionalId: a.profesionalId, activo: true } }),
    db.invitacionUsuario.findMany({ where: { profesionalId: a.profesionalId, usada: null, cancelada: null, vence: { gt: ahora } }, select: { email: true } }),
  ]);
  if (pendientes.some((p) => p.email === email)) return { ok: false, error: "Ya invitaste a ese correo: copia el link de la invitación pendiente o cancélala para mandar otra." };
  if (usuarios + pendientes.length >= MAX_USUARIOS) return { ok: false, error: `Tu cuenta llegó a ${MAX_USUARIOS} usuarios. Desactiva alguno para invitar a otro.` };

  const token = randomBytes(32).toString("base64url");
  const inv = await db.invitacionUsuario.create({
    data: {
      profesionalId: a.profesionalId,
      email,
      nombre: a.nombre.trim(),
      rol: a.rol,
      token: hashInvitacion(token),
      cifrado: a.cifrar(token),
      vence: new Date(ahora.getTime() + VIGENCIA_INVITACION_DIAS * 86_400_000),
      invitadoPor: a.invitadoPor,
    },
    select: { id: true },
  });
  return { ok: true, token, invitacionId: inv.id };
}

export type EstadoInvitacion = "vigente" | "vencida" | "usada" | "cancelada" | "no-existe";

export async function buscarInvitacion(db: PrismaClient, token: string, ahora = new Date()) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return { estado: "no-existe" as EstadoInvitacion, invitacion: null };
  const invitacion = await db.invitacionUsuario.findUnique({
    where: { token: hashInvitacion(token) },
    include: { profesional: { select: { nombre: true } } },
  });
  const estado: EstadoInvitacion = !invitacion
    ? "no-existe"
    : invitacion.usada
      ? "usada"
      : invitacion.cancelada
        ? "cancelada"
        : invitacion.vence <= ahora
          ? "vencida"
          : "vigente";
  return { estado, invitacion };
}

/** El invitado pone su contraseña: se crea el usuario y la invitación queda usada (una sola vez, aunque lleguen dos a la vez). */
export async function aceptarInvitacion(db: PrismaClient, a: { token: string; nombre: string; passwordHash: string; ahora?: Date }) {
  const ahora = a.ahora ?? new Date();
  const { estado, invitacion } = await buscarInvitacion(db, a.token, ahora);
  if (estado !== "vigente" || !invitacion) return { ok: false as const, estado };
  return db.$transaction(async (tx) => {
    const marcada = await tx.invitacionUsuario.updateMany({ where: { id: invitacion.id, usada: null, cancelada: null, vence: { gt: ahora } }, data: { usada: ahora } });
    if (marcada.count !== 1) return { ok: false as const, estado: "usada" as EstadoInvitacion };
    if (await tx.usuario.findUnique({ where: { email: invitacion.email }, select: { id: true } })) {
      throw new Error("Ese correo ya tiene una cuenta en fissa.");
    }
    const usuario = await tx.usuario.create({
      data: { email: invitacion.email, nombre: a.nombre.trim() || invitacion.nombre, passwordHash: a.passwordHash, rol: invitacion.rol, profesionalId: invitacion.profesionalId },
      select: { id: true, rol: true, profesionalId: true },
    });
    return { ok: true as const, usuario };
  });
}

/** Cambios que el dueño hace a sus usuarios. Nunca al dueño ni a usuarios de otra cuenta. */
export async function cambiarUsuario(
  db: PrismaClient,
  a: { profesionalId: string; usuarioId: string; cambio: { activo: boolean } | { rol: RolInvitable } },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const u = await db.usuario.findFirst({ where: { id: a.usuarioId, profesionalId: a.profesionalId }, select: { rol: true } });
  if (!u) return { ok: false, error: "Ese usuario no es de tu cuenta." };
  if (u.rol === "DUENO" || u.rol === "ADMIN") return { ok: false, error: "El dueño de la cuenta no se puede cambiar desde aquí." };
  await db.usuario.update({ where: { id: a.usuarioId }, data: a.cambio });
  return { ok: true };
}

export async function cancelarInvitacion(db: PrismaClient, profesionalId: string, invitacionId: string, ahora = new Date()) {
  const r = await db.invitacionUsuario.updateMany({ where: { id: invitacionId, profesionalId, usada: null, cancelada: null }, data: { cancelada: ahora } });
  return r.count === 1;
}
