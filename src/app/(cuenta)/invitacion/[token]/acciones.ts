"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { cifrarContrasena, iniciarSesion, marcarBienvenida } from "@/lib/auth";
import { db } from "@/lib/db";
import { VERSION_LEGAL } from "@/lib/legal";
import { aceptarInvitacion } from "@/lib/usuarios";

export type EstadoAceptar = { error?: string };

const esquema = z
  .object({
    token: z.string(),
    nombre: z.string().trim().min(2, "Escribe tu nombre."),
    contrasena: z.string().min(8, "Usa al menos 8 caracteres."),
    confirmar: z.string(),
  })
  .refine((d) => d.contrasena === d.confirmar, { message: "Las dos contraseñas no coinciden." });

export async function aceptar(_: EstadoAceptar, form: FormData): Promise<EstadoAceptar> {
  const d = esquema.safeParse(Object.fromEntries(form));
  if (!d.success) return { error: d.error.issues[0]?.message };
  let r;
  try {
    r = await aceptarInvitacion(db, { token: d.data.token, nombre: d.data.nombre, passwordHash: await cifrarContrasena(d.data.contrasena) });
  } catch {
    return { error: "Ese correo ya tiene una cuenta en fissa: entra con tu contraseña." };
  }
  if (!r.ok) return { error: "Esta invitación ya no sirve: pídele a quien te invitó que te mande otra." };
  await db.usuario.update({ where: { id: r.usuario.id }, data: { ultimoAcceso: new Date(), versionLegal: VERSION_LEGAL, aceptoLegal: new Date() } });
  await iniciarSesion({ uid: r.usuario.id, rol: r.usuario.rol, pid: r.usuario.profesionalId });
  await marcarBienvenida();
  redirect("/app?bienvenida=1");
}
