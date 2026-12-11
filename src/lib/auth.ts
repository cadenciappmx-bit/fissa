import "server-only";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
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
      profesionalId: true,
      profesional: { select: { id: true, nombre: true, profesion: true, pasoAlta: true } },
    },
  });
  if (!usuario || !usuario.activo) return null;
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
