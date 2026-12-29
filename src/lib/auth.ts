import "server-only";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { puede, type Permiso } from "./permisos";
import { COOKIE_SESION, DURACION_SESION_SEG, firmarSesion, verificarSesion, type DatosSesion } from "./token";

export async function cifrarContrasena(contrasena: string) {
  return bcrypt.hash(contrasena, 12);
}

export async function compararContrasena(contrasena: string, hash: string) {
  return bcrypt.compare(contrasena, hash);
}

/** Cookie de un solo uso: el panel muestra la bienvenida de fissa una vez, justo después de un acceso explícito. */
export const COOKIE_BIENVENIDA = "fissa_bienvenida";

/** Marca que la persona acaba de entrar con su contraseña (no en recargas ni al renovar la sesión). */
export async function marcarBienvenida() {
  (await cookies()).set(COOKIE_BIENVENIDA, "1", { maxAge: 120, path: "/", sameSite: "lax", httpOnly: false });
}

export async function iniciarSesion(datos: DatosSesion) {
  const token = await firmarSesion(datos);
  (await cookies()).set(COOKIE_SESION, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACION_SESION_SEG,
  });
}

export async function cerrarSesion() {
  (await cookies()).delete(COOKIE_SESION);
}

/** El usuario de esta petición, verificado contra la base de datos (una vez por petición). */
export const usuarioActual = cache(async () => {
  const sesion = await verificarSesion((await cookies()).get(COOKIE_SESION)?.value);
  if (!sesion) return null;
  const usuario = await db.usuario.findUnique({
    where: { id: sesion.uid },
    select: {
      id: true,
      email: true,
      nombre: true,
      rol: true,
      activo: true,
      sesionVersion: true,
      profesionalId: true,
      profesional: { select: { id: true, nombre: true, profesion: true, pasoAlta: true } },
      foto: { select: { actualizado: true } }, // solo si tiene foto y de cuándo (para el avatar)
    },
  });
  // Una sesión abierta antes de cambiar o recuperar la contraseña ya no sirve.
  if (!usuario || !usuario.activo || usuario.sesionVersion !== (sesion.v ?? 0)) return null;
  return usuario;
});

export type UsuarioActual = NonNullable<Awaited<ReturnType<typeof usuarioActual>>>;

/** Exige sesión (y un permiso, si se indica). Úsalo en cada página, acción y ruta protegida. */
export async function requerirUsuario(permiso?: Permiso): Promise<UsuarioActual> {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/entrar");
  if (permiso && !puede(usuario.rol, permiso)) {
    redirect(usuario.rol === "ADMIN" ? "/admin" : "/app?sin-permiso=1");
  }
  return usuario;
}

/** Igual que requerirUsuario, pero además exige que pertenezca a un profesional. */
export async function requerirProfesional(permiso?: Permiso) {
  const usuario = await requerirUsuario(permiso);
  if (!usuario.profesional) redirect(usuario.rol === "ADMIN" ? "/admin" : "/entrar");
  return { usuario, profesional: usuario.profesional };
}

/** La dirección IP de quien hace la petición, según el proxy de enfrente (para el límite de intentos). */
export async function ipDeLaPeticion(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "desconocida";
}
