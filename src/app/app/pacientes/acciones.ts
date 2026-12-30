"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { validarPaciente } from "@/lib/pacientes/datos";
import { lecturaParaFormulario, type LecturaConstancia } from "@/lib/pacientes/lectura-constancia";
import { crearLinkPaciente, VIGENCIA_PREDETERMINADA, VIGENCIAS } from "@/lib/pacientes/links";

export type Estado = {
  error?: string;
  campos?: Record<string, string>;
  ok?: boolean;
  valores?: Record<string, string>;
};

const CAMPOS = ["nombre", "rfc", "regimenFiscal", "codigoPostal", "usoCfdi", "email", "telefono"] as const;

function leer(form: FormData) {
  return Object.fromEntries(CAMPOS.map((c) => [c, String(form.get(c) ?? "")])) as Record<(typeof CAMPOS)[number], string>;
}

function vigencia(form: FormData): number {
  const dias = Number(form.get("vigencia"));
  return VIGENCIAS.some((v) => v.dias === dias) ? dias : VIGENCIA_PREDETERMINADA;
}

/** Busca el paciente del profesional en sesión; nunca el de otra cuenta. */
async function pacienteDe(profesionalId: string, id: string) {
  return db.paciente.findFirst({ where: { id, profesionalId } });
}

export async function guardarPaciente(_: Estado, form: FormData): Promise<Estado> {
  const { profesional } = await requerirProfesional("pacientes");
  const entrada = leer(form);
  const r = validarPaciente(entrada, { completo: false });
  if (!r.ok) return { campos: r.campos, valores: entrada };

  const id = String(form.get("id") ?? "") || null;
  if (id && !(await pacienteDe(profesional.id, id))) return { error: "Ese paciente no existe." };

  if (r.datos.rfc) {
    const otro = await db.paciente.findFirst({
      where: { profesionalId: profesional.id, rfc: r.datos.rfc, ...(id ? { NOT: { id } } : {}) },
      select: { nombre: true },
    });
    if (otro) return { campos: { rfc: `Ya tienes a ${otro.nombre} con este RFC.` }, valores: entrada };
  }

  // Si se llenó leyendo su constancia, se anota (como cuando la sube el paciente); capturar a mano no lo borra.
  const data = form.get("origen") === "constancia" ? { ...r.datos, desdeConstancia: true } : r.datos;
  if (id) {
    await db.paciente.update({ where: { id }, data });
    refresh();
    return { ok: true };
  }
  const nuevo = await db.paciente.create({ data: { ...data, profesionalId: profesional.id } });
  redirect(`/app/pacientes/${nuevo.id}?guardado=1`);
}

/** El paciente le mandó su constancia al profesional (por WhatsApp, correo…): se leen sus datos para revisarlos y guardarlos. */
export async function leerConstanciaEnPanel(_: LecturaConstancia, form: FormData): Promise<LecturaConstancia> {
  await requerirProfesional("pacientes");
  return lecturaParaFormulario(form.get("constancia"), "profesional");
}

/** Paciente nuevo del que solo se sabe el nombre: se crea y se le manda el link. */
export async function pedirDatosPorLink(_: Estado, form: FormData): Promise<Estado> {
  const { profesional } = await requerirProfesional("pacientes");
  const entrada = leer(form);
  const r = validarPaciente({ nombre: entrada.nombre, telefono: entrada.telefono, email: entrada.email }, { completo: false });
  if (!r.ok) return { campos: r.campos, valores: entrada };
  const paciente = await db.paciente.create({ data: { ...r.datos, profesionalId: profesional.id } });
  await crearLinkPaciente(profesional.id, paciente.id, vigencia(form));
  redirect(`/app/pacientes/${paciente.id}?link=nuevo`);
}

export async function crearLink(_: Estado, form: FormData): Promise<Estado> {
  const { profesional } = await requerirProfesional("pacientes");
  const paciente = await pacienteDe(profesional.id, String(form.get("pacienteId") ?? ""));
  if (!paciente) return { error: "Ese paciente no existe." };
  await crearLinkPaciente(profesional.id, paciente.id, vigencia(form));
  refresh();
  return { ok: true };
}

export async function cancelarLink(_: Estado, form: FormData): Promise<Estado> {
  const { profesional } = await requerirProfesional("pacientes");
  await db.linkPaciente.updateMany({
    where: { id: String(form.get("linkId") ?? ""), profesionalId: profesional.id, estado: "PENDIENTE" },
    data: { estado: "VENCIDO" },
  });
  refresh();
  return { ok: true };
}

export async function borrarPaciente(_: Estado, form: FormData): Promise<Estado> {
  const { profesional } = await requerirProfesional("pacientes");
  const paciente = await pacienteDe(profesional.id, String(form.get("id") ?? ""));
  if (!paciente) return { error: "Ese paciente no existe." };
  const facturas = await db.factura.count({ where: { pacienteId: paciente.id } });
  if (facturas > 0) {
    return { error: "Este paciente ya tiene facturas. Se queda en tu directorio para que las encuentres." };
  }
  await db.paciente.delete({ where: { id: paciente.id } });
  redirect("/app/pacientes?borrado=1");
}
