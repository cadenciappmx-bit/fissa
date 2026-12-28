// Firma y verificación del token de sesión (JWT HS256 en una cookie httpOnly).
// Sin dependencias de servidor de Next para poder usarlo también en proxy.ts y en pruebas.
import { jwtVerify, SignJWT } from "jose";

export const COOKIE_SESION = "fissa_sesion";
export const DURACION_SESION_SEG = 60 * 60 * 24 * 30; // 30 días

export type Rol = "DUENO" | "PROFESIONAL_ADICIONAL" | "RECEPCION" | "ADMIN";
/** v: versión de sesión del usuario; si cambió la contraseña, las sesiones con una versión anterior ya no sirven. */
export type DatosSesion = { uid: string; rol: Rol; pid: string | null; v?: number };

function secreto() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET debe tener al menos 32 caracteres (ver .env.example)");
  return new TextEncoder().encode(s);
}

export async function firmarSesion(datos: DatosSesion): Promise<string> {
  return new SignJWT({ rol: datos.rol, pid: datos.pid, v: datos.v ?? 0 })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(datos.uid)
    .setIssuedAt()
    .setExpirationTime(`${DURACION_SESION_SEG}s`)
    .sign(secreto());
}

export async function verificarSesion(token: string | undefined): Promise<DatosSesion | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secreto(), { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.rol !== "string") return null;
    return { uid: payload.sub, rol: payload.rol as Rol, pid: (payload.pid as string | null) ?? null, v: typeof payload.v === "number" ? payload.v : 0 };
  } catch {
    return null;
  }
}
