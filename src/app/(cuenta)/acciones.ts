"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { cerrarSesion, cifrarContrasena, compararContrasena, iniciarSesion } from "@/lib/auth";
import { db } from "@/lib/db";
import { agregarServiciosDePlantilla } from "@/lib/catalogo/cuenta";
import { indiceVigenteONulo } from "@/lib/catalogo/servidor";
import { VERSION_LEGAL } from "@/lib/legal";
import { finDePrueba } from "@/lib/plan";
import { profesionPorClave } from "@/lib/profesiones";

export type EstadoFormulario = {
  error?: string;
  campos?: Partial<Record<string, string>>;
  valores?: Record<string, string>;
};

const esquemaRegistro = z.object({
  nombre: z.string().trim().min(2, "Escribe tu nombre."),
  email: z.string().trim().toLowerCase().email("Revisa tu correo."),
  contrasena: z.string().min(8, "Usa al menos 8 caracteres."),
  profesion: z.string().refine((p) => !!profesionPorClave(p), "Elige tu profesión."),
  acepto: z.literal("on", { error: "Para crear tu cuenta, acepta el aviso de privacidad y los términos de uso." }),
});

function erroresDeCampos(e: z.ZodError) {
  const campos: Record<string, string> = {};
  for (const issue of e.issues) {
    const k = String(issue.path[0]);
    campos[k] ??= issue.message;
  }
  return campos;
}

export async function registrar(_: EstadoFormulario, form: FormData): Promise<EstadoFormulario> {
  const valores = Object.fromEntries(["nombre", "email", "profesion", "acepto"].map((k) => [k, String(form.get(k) ?? "")]));
  const r = esquemaRegistro.safeParse(Object.fromEntries(form));
  if (!r.success) return { campos: erroresDeCampos(r.error), valores };

  const { nombre, email, contrasena, profesion } = r.data;
  if (await db.usuario.findUnique({ where: { email }, select: { id: true } })) {
    return { campos: { email: "Ya hay una cuenta con este correo. ¿Quieres entrar?" }, valores };
  }

  const passwordHash = await cifrarContrasena(contrasena);
  const usuario = await db.usuario.create({
    data: {
      email,
      nombre,
      passwordHash,
      rol: "DUENO",
      versionLegal: VERSION_LEGAL,
      aceptoLegal: new Date(),
      profesional: { create: { nombre, profesion, pruebaHasta: finDePrueba(new Date()) } },
    },
    select: { id: true, rol: true, profesionalId: true },
  });
  // Los servicios de su profesión, primero; los productos solo si dice que los vende
  const indice = await indiceVigenteONulo();
  if (indice) await agregarServiciosDePlantilla(db, usuario.profesionalId!, profesion, indice);
  await iniciarSesion({ uid: usuario.id, rol: usuario.rol, pid: usuario.profesionalId });
  redirect("/app/alta/profesion");
}

const esquemaEntrar = z.object({
  email: z.string().trim().toLowerCase().email("Revisa tu correo."),
  contrasena: z.string().min(1, "Escribe tu contraseña."),
});

// Hash de relleno para que tarde lo mismo con o sin cuenta (no revela qué correos existen).
let hashRelleno: Promise<string> | undefined;
const relleno = () => (hashRelleno ??= cifrarContrasena("relleno-sin-cuenta"));

export async function entrar(_: EstadoFormulario, form: FormData): Promise<EstadoFormulario> {
  const valores = { email: String(form.get("email") ?? "") };
  const r = esquemaEntrar.safeParse(Object.fromEntries(form));
  if (!r.success) return { campos: erroresDeCampos(r.error), valores };

  const usuario = await db.usuario.findUnique({ where: { email: r.data.email } });
  const correcta = await compararContrasena(r.data.contrasena, usuario?.passwordHash ?? (await relleno()));
  if (!usuario || !correcta || !usuario.activo) {
    return { error: "El correo o la contraseña no coinciden.", valores };
  }

  await db.usuario.update({ where: { id: usuario.id }, data: { ultimoAcceso: new Date() } });
  await iniciarSesion({ uid: usuario.id, rol: usuario.rol, pid: usuario.profesionalId });
  redirect(usuario.rol === "ADMIN" ? "/admin" : "/app");
}

export async function salir() {
  await cerrarSesion();
  redirect("/");
}
