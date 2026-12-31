"use server";

import { correoYaRegistrado } from "@/lib/correo-clave";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { cerrarSesion, cifrarContrasena, compararContrasena, iniciarSesion, marcarBienvenida, ipDeLaPeticion } from "@/lib/auth";
import {
  crearRecuperacion,
  esperaPorIntentos,
  minutosEnPalabras,
  olvidarIntentos,
  registrarIntento,
  usarRecuperacion,
  VIGENCIA_RECUPERACION_MIN,
} from "@/lib/acceso";
import { correoSencillo, enviarCorreo } from "@/lib/correo";
import { urlBase } from "@/lib/pacientes/links";
import { db } from "@/lib/db";
import { agregarServiciosDePlantilla } from "@/lib/catalogo/cuenta";
import { indiceVigenteONulo } from "@/lib/catalogo/servidor";
import { VERSION_LEGAL } from "@/lib/legal";
import { finDePrueba } from "@/lib/plan";
import { enviarBienvenida } from "@/lib/plan-correos";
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
  // Con puntos o «+algo» en Gmail sigue siendo el mismo buzón: cuenta como el mismo correo
  if (await correoYaRegistrado(db, email)) {
    return { campos: { email: "Ya hay una cuenta con este correo. ¿Quieres entrar?" }, valores };
  }

  const passwordHash = await cifrarContrasena(contrasena);
  const pruebaHasta = finDePrueba(new Date());
  const usuario = await db.usuario.create({
    data: {
      email,
      nombre,
      passwordHash,
      rol: "DUENO",
      versionLegal: VERSION_LEGAL,
      aceptoLegal: new Date(),
      profesional: { create: { nombre, profesion, pruebaHasta } },
    },
    select: { id: true, rol: true, profesionalId: true },
  });
  // Los servicios de su profesión, primero; los productos solo si dice que los vende
  const indice = await indiceVigenteONulo();
  if (indice) await agregarServiciosDePlantilla(db, usuario.profesionalId!, profesion, indice);
  await iniciarSesion({ uid: usuario.id, rol: usuario.rol, pid: usuario.profesionalId });
  await marcarBienvenida();
  // El correo de bienvenida sale después de responder: si el correo falla, el registro ya quedó
  const base = await urlBase().catch(() => null);
  if (base) after(() => enviarBienvenida({ para: email, nombre, hasta: pruebaHasta }, base));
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

  // Límite de intentos: con el correo o la conexión bloqueados no se revisa la contraseña.
  const claves = { correo: r.data.email, ip: await ipDeLaPeticion() };
  const espera = await esperaPorIntentos(db, "entrar", claves);
  if (espera) {
    return {
      error:
        espera.por === "correo"
          ? `Por seguridad pausamos la entrada con este correo ${minutosEnPalabras(espera.minutos)}, porque hubo varios intentos con la contraseña equivocada. Si no la recuerdas, recupérala.`
          : `Hubo demasiados intentos desde esta conexión. Espera ${minutosEnPalabras(espera.minutos)} e intenta de nuevo.`,
      valores,
    };
  }

  const usuario = await db.usuario.findUnique({ where: { email: r.data.email } });
  const correcta = await compararContrasena(r.data.contrasena, usuario?.passwordHash ?? (await relleno()));
  if (!usuario || !correcta || !usuario.activo) {
    await registrarIntento(db, "entrar", claves);
    return { error: "El correo o la contraseña no coinciden.", valores };
  }

  await olvidarIntentos(db, "entrar", r.data.email);
  await db.usuario.update({ where: { id: usuario.id }, data: { ultimoAcceso: new Date() } });
  await iniciarSesion({ uid: usuario.id, rol: usuario.rol, pid: usuario.profesionalId, v: usuario.sesionVersion });
  await marcarBienvenida();
  redirect(usuario.rol === "ADMIN" ? "/admin" : "/app");
}

// ───────────── Recuperar la contraseña ─────────────

export type EstadoRecuperar = { enviado?: boolean; error?: string; campos?: Partial<Record<string, string>>; valores?: Record<string, string> };

/**
 * Manda el link si hay una cuenta con ese correo. La respuesta es la misma haya cuenta o no, para no revelar
 * qué correos están registrados; el límite cuenta todas las peticiones, existan o no.
 */
export async function pedirRecuperacion(_: EstadoRecuperar, form: FormData): Promise<EstadoRecuperar> {
  const valores = { email: String(form.get("email") ?? "") };
  const r = z.object({ email: esquemaEntrar.shape.email }).safeParse(Object.fromEntries(form));
  if (!r.success) return { campos: erroresDeCampos(r.error), valores };
  const claves = { correo: r.data.email, ip: await ipDeLaPeticion() };
  const espera = await esperaPorIntentos(db, "recuperar", claves);
  if (espera) {
    return {
      error:
        espera.por === "correo"
          ? `Ya se pidieron varios links para este correo. Revisa tu bandeja (y la carpeta de spam) o espera ${minutosEnPalabras(espera.minutos)} para pedir otro.`
          : `Hubo demasiadas solicitudes desde esta conexión. Espera ${minutosEnPalabras(espera.minutos)} e intenta de nuevo.`,
      valores,
    };
  }
  await registrarIntento(db, "recuperar", claves);
  const usuario = await db.usuario.findUnique({ where: { email: r.data.email }, select: { id: true, nombre: true, activo: true } });
  if (usuario?.activo) {
    const token = await crearRecuperacion(db, usuario.id);
    const base = await urlBase();
    const correo = correoSencillo({
      saludo: `Hola, ${usuario.nombre.split(" ")[0]}:`,
      parrafos: [
        "Pediste cambiar tu contraseña de fissa. Usa este botón para escribir una nueva.",
        `El link sirve una sola vez y vence en ${VIGENCIA_RECUPERACION_MIN === 60 ? "una hora" : minutosEnPalabras(VIGENCIA_RECUPERACION_MIN)}.`,
      ],
      boton: { texto: "Escribir mi nueva contraseña", url: `${base}/recuperar/${token}` },
      nota: "Si no lo pediste tú, ignora este correo: tu contraseña no cambia.",
    });
    try {
      await enviarCorreo({ para: r.data.email, asunto: "Cambia tu contraseña de fissa", ...correo });
    } catch (e) {
      console.error("Recuperar contraseña: no se pudo mandar el correo", e instanceof Error ? e.message : e);
      return { error: "No pudimos mandar el correo en este momento. Intenta de nuevo en unos minutos.", valores };
    }
  }
  return { enviado: true, valores };
}

const esquemaNueva = z
  .object({
    token: z.string().min(20),
    contrasena: z.string().min(8, "Usa al menos 8 caracteres."),
    confirmar: z.string(),
  })
  .refine((d) => d.contrasena === d.confirmar, { message: "Las dos contraseñas no coinciden.", path: ["confirmar"] });

export async function cambiarConRecuperacion(_: EstadoFormulario, form: FormData): Promise<EstadoFormulario> {
  const d = esquemaNueva.safeParse(Object.fromEntries(form));
  if (!d.success) return { campos: erroresDeCampos(d.error) };
  const r = await usarRecuperacion(db, d.data.token, await cifrarContrasena(d.data.contrasena));
  if (!r.ok) return { error: "Este link ya no sirve: vence en una hora y se usa una sola vez. Pide otro." };
  const u = await db.usuario.findUniqueOrThrow({ where: { id: r.usuarioId }, select: { email: true } });
  await olvidarIntentos(db, "entrar", u.email);
  await cerrarSesion();
  redirect("/entrar?contrasena=nueva");
}

export async function salir() {
  await cerrarSesion();
  redirect("/");
}
