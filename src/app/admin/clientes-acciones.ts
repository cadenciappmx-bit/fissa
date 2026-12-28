"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { extenderPrueba, quitarPago, registrarPago, responderMensaje } from "@/lib/admin/clientes";
import { requerirUsuario } from "@/lib/auth";
import { correoSencillo, enviarCorreo } from "@/lib/correo";
import { db } from "@/lib/db";
import { fechaConAnio } from "@/lib/fechas";
import { urlBase } from "@/lib/pacientes/links";
import { nombrePeriodo, periodoValido } from "@/lib/plan";

export type EstadoCliente = { ok?: string; error?: string };

const esquemaPago = z.object({
  profesionalId: z.string().min(1),
  periodo: z.string().refine(periodoValido, "Elige el mes."),
  monto: z
    .string()
    .transform((v) => Number(v.replace(/[$,\s]/g, "")))
    .refine((v) => Number.isFinite(v) && v >= 0 && v < 100_000, "Escribe el monto (0 si es cortesía)."),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escribe la fecha del pago."),
  referencia: z.string().max(60).optional(),
  nota: z.string().max(300).optional(),
  avisoId: z.string().optional(),
});

/** Registra el pago de un mes y le avisa al cliente por correo. */
export async function guardarPago(_: EstadoCliente, form: FormData): Promise<EstadoCliente> {
  const admin = await requerirUsuario("administracion");
  const d = esquemaPago.safeParse(Object.fromEntries(form));
  if (!d.success) return { error: d.error.issues[0]?.message };
  try {
    const fechaPago = new Date(`${d.data.fecha}T18:00:00Z`); // mediodía en el centro de México
    const dueno = await registrarPago(db, { ...d.data, fechaPago, registradoPor: admin.email, avisoId: d.data.avisoId || null });
    if (dueno) {
      const correo = correoSencillo({
        saludo: `Hola ${dueno.nombre},`,
        parrafos: [
          d.data.monto === 0
            ? `Te dimos ${nombrePeriodo(d.data.periodo)} de cortesía en fissa.`
            : `Confirmamos tu pago de $${d.data.monto.toFixed(2)} por ${nombrePeriodo(d.data.periodo)}, recibido el ${fechaConAnio(fechaPago)}.`,
          "Gracias por usar fissa.",
        ],
        boton: { texto: "Ver mi plan", url: `${await urlBase()}/app/configuracion` },
      });
      await enviarCorreo({ para: dueno.email, asunto: `Tu pago de ${nombrePeriodo(d.data.periodo)} quedó registrado`, ...correo }).catch(() => undefined);
    }
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo guardar el pago." };
  }
  refresh();
  return { ok: `Pago de ${nombrePeriodo(d.data.periodo)} registrado.` };
}

export async function borrarPago(_: EstadoCliente, form: FormData): Promise<EstadoCliente> {
  await requerirUsuario("administracion");
  const ok = await quitarPago(db, String(form.get("profesionalId") ?? ""), String(form.get("periodo") ?? ""));
  refresh();
  return ok ? { ok: "Pago quitado." } : { error: "Ese pago ya no estaba." };
}

export async function alargarPrueba(_: EstadoCliente, form: FormData): Promise<EstadoCliente> {
  await requerirUsuario("administracion");
  try {
    const hasta = await extenderPrueba(db, String(form.get("profesionalId") ?? ""), Number(form.get("dias")));
    refresh();
    return { ok: `Prueba extendida hasta el ${fechaConAnio(new Date(hasta.getTime() - 1))}.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo extender." };
  }
}

export async function guardarNota(_: EstadoCliente, form: FormData): Promise<EstadoCliente> {
  await requerirUsuario("administracion");
  const nota = String(form.get("nota") ?? "").trim().slice(0, 2000);
  await db.profesional.update({ where: { id: String(form.get("profesionalId") ?? "") }, data: { notaAdmin: nota || null } });
  refresh();
  return { ok: "Nota guardada." };
}

export async function responder(_: EstadoCliente, form: FormData): Promise<EstadoCliente> {
  const admin = await requerirUsuario("administracion");
  const respuesta = String(form.get("respuesta") ?? "");
  try {
    const m = await responderMensaje(db, { id: String(form.get("id") ?? ""), respuesta, por: admin.email });
    const correo = correoSencillo({
      saludo: "Hola,",
      parrafos: [`Te respondimos sobre «${m.asunto}»:`, respuesta.trim()],
      boton: { texto: "Ver en fissa", url: `${await urlBase()}/app/ayuda` },
    });
    await enviarCorreo({ para: m.para, asunto: `Re: ${m.asunto}`, ...correo }).catch(() => undefined);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo responder." };
  }
  refresh();
  return { ok: "Respuesta enviada." };
}
