"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { cifrarContrasena, compararContrasena, iniciarSesion, requerirProfesional, requerirUsuario } from "@/lib/auth";
import { cifrar } from "@/lib/cifrado";
import { correoSencillo, enviarCorreo } from "@/lib/correo";
import { db } from "@/lib/db";
import { fechaCorta } from "@/lib/fechas";
import { revisarConexionFacturapi } from "@/lib/facturacion/proveedor";
import { revisarLogo } from "@/lib/logo";
import { urlBase } from "@/lib/pacientes/links";
import { PLAN, periodoValido, nombreCiclo } from "@/lib/plan";
import { anclaDeCuenta } from "@/lib/plan-datos";
import { NOMBRE_ROL } from "@/lib/permisos";
import { cambiarUsuario, cancelarInvitacion, invitarUsuario, ROLES_INVITABLES, VIGENCIA_INVITACION_DIAS, type RolInvitable } from "@/lib/usuarios";

export type EstadoConfig = { ok?: string; error?: string; url?: string; campos?: Record<string, string> };

const primerError = (e: z.ZodError) => e.issues[0]?.message ?? "Revisa los datos.";

// ── Contraseña (cualquier usuario) ──────────────────────────────────────────

const esquemaContrasena = z
  .object({
    actual: z.string().min(1, "Escribe tu contraseña actual."),
    nueva: z.string().min(8, "La nueva contraseña necesita al menos 8 caracteres."),
    confirmar: z.string(),
  })
  .refine((d) => d.nueva === d.confirmar, { message: "Las dos contraseñas nuevas no coinciden.", path: ["confirmar"] })
  .refine((d) => d.nueva !== d.actual, { message: "La nueva contraseña debe ser distinta a la actual.", path: ["nueva"] });

export async function cambiarContrasena(_: EstadoConfig, form: FormData): Promise<EstadoConfig> {
  // Cualquier usuario con sesión: profesionales, recepción y administración (/admin/cuenta)
  const usuario = await requerirUsuario();
  const d = esquemaContrasena.safeParse(Object.fromEntries(form));
  if (!d.success) return { error: primerError(d.error) };
  const u = await db.usuario.findUniqueOrThrow({ where: { id: usuario.id }, select: { passwordHash: true } });
  if (!(await compararContrasena(d.data.actual, u.passwordHash))) return { error: "Tu contraseña actual no es esa." };
  // Sube la versión de sesión: se cierran las sesiones en otros aparatos y esta se renueva.
  const nuevo = await db.usuario.update({
    where: { id: usuario.id },
    data: { passwordHash: await cifrarContrasena(d.data.nueva), sesionVersion: { increment: 1 } },
    select: { id: true, rol: true, profesionalId: true, sesionVersion: true },
  });
  await iniciarSesion({ uid: nuevo.id, rol: nuevo.rol, pid: nuevo.profesionalId, v: nuevo.sesionVersion });
  return { ok: "Listo: tu contraseña cambió y cerramos tu sesión en otros aparatos. La próxima vez entra con la nueva." };
}

// ── Usuarios de la cuenta (solo el dueño) ───────────────────────────────────

const esquemaInvitar = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre de la persona."),
  email: z.string().trim().toLowerCase().email("Revisa el correo."),
  rol: z.enum(ROLES_INVITABLES, { message: "Elige qué va a hacer en tu cuenta." }),
});

export async function invitar(_: EstadoConfig, form: FormData): Promise<EstadoConfig> {
  const { usuario, profesional } = await requerirProfesional("usuarios");
  const d = esquemaInvitar.safeParse(Object.fromEntries(form));
  if (!d.success) return { error: primerError(d.error) };
  const r = await invitarUsuario(db, { profesionalId: profesional.id, ...d.data, invitadoPor: usuario.email, cifrar });
  if (!r.ok) return { error: r.error };

  const url = `${await urlBase()}/invitacion/${r.token}`;
  const vence = new Date(Date.now() + VIGENCIA_INVITACION_DIAS * 86_400_000);
  const funciones =
    d.data.rol === "RECEPCION"
      ? "Podrás registrar pacientes, mandarles su link y hacer sus facturas. No verás los impuestos ni la configuración."
      : "Podrás facturar, atender pacientes, editar el catálogo y ver el resumen del mes.";
  const correo = correoSencillo({
    saludo: `Hola ${d.data.nombre},`,
    parrafos: [`${profesional.nombre} te invitó a su cuenta de fissa como ${NOMBRE_ROL[d.data.rol].toLowerCase()}.`, funciones],
    boton: { texto: "Crear mi contraseña", url },
    nota: `El link es solo para ti, sirve una vez y vence el ${fechaCorta(vence)}.`,
  });
  let aviso = "";
  try {
    await enviarCorreo({ para: d.data.email, asunto: `${profesional.nombre} te invitó a fissa`, ...correo, responderA: usuario.email });
  } catch {
    aviso = " No pudimos mandar el correo: copia el link y mándaselo tú.";
  }
  refresh();
  return { ok: `Invitación enviada a ${d.data.email}.${aviso}`, url };
}

export async function cancelar(_: EstadoConfig, form: FormData): Promise<EstadoConfig> {
  const { profesional } = await requerirProfesional("usuarios");
  const ok = await cancelarInvitacion(db, profesional.id, String(form.get("id") ?? ""));
  refresh();
  return ok ? { ok: "Invitación cancelada: el link ya no sirve." } : { error: "Esa invitación ya no estaba pendiente." };
}

export async function cambiar(_: EstadoConfig, form: FormData): Promise<EstadoConfig> {
  const { profesional } = await requerirProfesional("usuarios");
  const usuarioId = String(form.get("usuario") ?? "");
  const que = String(form.get("cambio") ?? "");
  const cambio: { activo: boolean } | { rol: RolInvitable } | null =
    que === "desactivar" ? { activo: false } : que === "activar" ? { activo: true } : que === "RECEPCION" || que === "PROFESIONAL_ADICIONAL" ? { rol: que } : null;
  if (!cambio) return { error: "No entendimos el cambio." };
  const r = await cambiarUsuario(db, { profesionalId: profesional.id, usuarioId, cambio });
  if (!r.ok) return { error: r.error };
  refresh();
  return {
    ok:
      que === "desactivar"
        ? "Usuario desactivado: ya no puede entrar. Sus facturas se quedan."
        : que === "activar"
          ? "Usuario activado: ya puede entrar otra vez."
          : `Ahora es ${NOMBRE_ROL[que as keyof typeof NOMBRE_ROL].toLowerCase()}.`,
  };
}

// ── Plan: avisar que ya se transfirió ───────────────────────────────────────

const esquemaPago = z.object({
  periodo: z.string().refine(periodoValido, "Elige el mes que pagaste."),
  referencia: z.string().trim().min(4, "Escribe la referencia o clave de rastreo de tu transferencia.").max(60, "La referencia es muy larga."),
  monto: z
    .string()
    .transform((v) => Number(v.replace(/[$,\s]/g, "")))
    .refine((v) => Number.isFinite(v) && v > 0 && v < 100_000, "Escribe cuánto transferiste."),
});

export async function avisarPago(_: EstadoConfig, form: FormData): Promise<EstadoConfig> {
  const { usuario, profesional } = await requerirProfesional("configuracion");
  const d = esquemaPago.safeParse(Object.fromEntries(form));
  if (!d.success) return { error: primerError(d.error) };
  const ya = await db.mensajeAyuda.count({ where: { profesionalId: profesional.id, tema: "pago", estado: "ABIERTO" } });
  if (ya >= 3) return { error: "Ya tenemos tus avisos de pago: en cuanto los confirmemos los verás aquí." };
  const mes = nombreCiclo(d.data.periodo, await anclaDeCuenta(db, profesional.id));
  await db.mensajeAyuda.create({
    data: {
      profesionalId: profesional.id,
      usuarioId: usuario.id,
      usuarioEmail: usuario.email,
      tema: "pago",
      asunto: `Aviso de pago de ${mes}`,
      mensaje: `Transferí $${d.data.monto.toFixed(2)} por ${PLAN.nombre} de ${mes}. Referencia: ${d.data.referencia}`,
      pagina: "/app/configuracion",
      datos: { periodo: d.data.periodo, monto: d.data.monto, referencia: d.data.referencia },
    },
  });
  refresh();
  return { ok: "Gracias: confirmamos tu pago en un día hábil y te avisamos por correo." };
}

// ── Conexión con el servicio de timbrado ────────────────────────────────────

export async function revisarConexion(): Promise<void> {
  const { profesional } = await requerirProfesional("configuracion");
  try {
    const p = await db.profesional.findUniqueOrThrow({ where: { id: profesional.id }, select: { id: true, facturapiOrgId: true } });
    await revisarConexionFacturapi(p);
  } catch (e) {
    console.error("Configuración: no se pudo revisar la conexión con FacturAPI", e instanceof Error ? e.message : e);
  }
  refresh();
}

// ── Logo para el PDF de las facturas ────────────────────────────────────────

export async function subirLogo(_: EstadoConfig, form: FormData): Promise<EstadoConfig> {
  const { profesional } = await requerirProfesional("configuracion");
  const archivo = form.get("logo");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Elige la imagen de tu logo." };
  const datos = new Uint8Array(await archivo.arrayBuffer());
  const r = await revisarLogo(datos);
  if (!r.ok) return { error: r.error };
  const guardar = { datos, tipo: r.tipo, ancho: r.ancho, alto: r.alto };
  await db.logoProfesional.upsert({ where: { profesionalId: profesional.id }, create: { profesionalId: profesional.id, ...guardar }, update: guardar });
  refresh();
  return { ok: "Listo: tu logo ya sale en el PDF de tus facturas." };
}

export async function quitarLogo(): Promise<void> {
  const { profesional } = await requerirProfesional("configuracion");
  await db.logoProfesional.deleteMany({ where: { profesionalId: profesional.id } });
  refresh();
}

// ── Foto del avatar (cualquier usuario, la suya) ────────────────────────────

export async function subirFoto(_: EstadoConfig, form: FormData): Promise<EstadoConfig> {
  const usuario = await requerirUsuario();
  const archivo = form.get("foto");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Elige una foto." };
  const datos = new Uint8Array(await archivo.arrayBuffer());
  const r = await revisarLogo(datos); // mismas reglas que el logo: PNG o JPG completo, de 50 a 2000 px y hasta 300 KB
  if (!r.ok) return { error: r.error.replace("El logo tiene", "La foto tiene") };
  await db.fotoUsuario.upsert({
    where: { usuarioId: usuario.id },
    create: { usuarioId: usuario.id, datos, tipo: r.tipo },
    update: { datos, tipo: r.tipo },
  });
  refresh();
  return { ok: "Listo: ya se ve tu foto." };
}

export async function quitarFoto(): Promise<void> {
  const usuario = await requerirUsuario();
  await db.fotoUsuario.deleteMany({ where: { usuarioId: usuario.id } });
  refresh();
}
