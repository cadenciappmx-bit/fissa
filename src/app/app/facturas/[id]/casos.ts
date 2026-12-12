"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { cancelarFactura, cancelarPago, respuestaDeCancelacion } from "@/lib/facturacion/cancelar";
import { esDePrueba, enviarPagoPorCorreo } from "@/lib/facturacion/entregar";
import { timbrarBorrador } from "@/lib/facturacion/emitir";
import { registrarPago } from "@/lib/facturacion/pagos";
import { fechaDePago } from "@/lib/fiscal/pagos";
import { datosCompletos } from "@/lib/pacientes/datos";
import { crearLinkPaciente, VIGENCIA_PREDETERMINADA } from "@/lib/pacientes/links";

// Casos especiales desde el detalle de la factura: venta al público a nombre de un paciente, pagos y cancelación.

export type EstadoCaso = { ok?: string; error?: string };

/**
 * Una venta al público que después pide factura. Si su global no se ha timbrado, la venta simplemente sale
 * de ella; si ya se timbró, al timbrarse la nominativa la global se cancela (motivo 04) y se vuelve a expedir.
 */
export async function facturarVentaAPaciente(_: EstadoCaso, form: FormData): Promise<EstadoCaso> {
  const { profesional } = await requerirProfesional("facturar");
  const id = String(form.get("id") ?? "");
  const venta = await db.factura.findFirst({
    where: { id, profesionalId: profesional.id, estado: "VENTA_PUBLICO" },
    include: { facturaGlobal: { select: { estado: true, facturapiId: true } } },
  });
  if (!venta) return { error: "Esa venta ya no está pendiente." };
  const paciente = await db.paciente.findFirst({ where: { id: String(form.get("pacienteId") ?? ""), profesionalId: profesional.id } });
  if (!paciente) return { error: "Elige a qué paciente se la facturas." };
  const g = venta.facturaGlobal;
  if (g?.estado === "ABIERTA" && g.facturapiId) return { error: "Su factura global se está timbrando en este momento. Intenta en un minuto." };

  const completo = datosCompletos(paciente);
  const pasada = await db.factura.updateMany({
    where: { id, estado: "VENTA_PUBLICO" },
    data: {
      estado: "BORRADOR",
      deVentaPublico: true,
      pacienteId: paciente.id,
      usoCfdi: completo ? (paciente.usoCfdi ?? "") : "",
      receptorRfc: null,
      receptorNombre: null,
      receptorRegimen: null,
      correoAlTimbrar: Boolean(paciente.email),
      // Sin timbrar, la global simplemente ya no la incluye; ya timbrada, se queda ligada hasta reexpedirla.
      ...(g?.estado === "TIMBRADA" ? {} : { facturaGlobalId: null }),
    },
  });
  if (pasada.count !== 1) return { error: "Esa venta ya no está pendiente." };

  if (!completo) {
    await crearLinkPaciente(profesional.id, paciente.id, VIGENCIA_PREDETERMINADA, id);
    redirect(`/app/facturas/${id}?link=nuevo`);
  }
  await timbrarBorrador(id);
  redirect(`/app/facturas/${id}?nueva=1`);
}

const esquemaPago = z.object({
  id: z.string().min(1),
  monto: z.coerce.number().positive("Escribe cuánto te pagaron.").max(99_999_999),
  fecha: z.string(),
  forma: z.enum(["01", "02", "03", "04", "28", "29"], { message: "Elige cómo te pagaron." }),
  correo: z.string().optional(),
});

export async function registrarPagoAccion(_: EstadoCaso, form: FormData): Promise<EstadoCaso> {
  const { usuario, profesional } = await requerirProfesional("facturar");
  const datos = esquemaPago.safeParse({
    id: form.get("id"),
    monto: String(form.get("monto") ?? "").replace(/[$,\s]/g, ""),
    fecha: form.get("fecha"),
    forma: form.get("forma"),
    correo: form.get("correo") ?? undefined,
  });
  if (!datos.success) return { error: datos.error.issues[0]?.message ?? "Revisa los datos del pago." };
  const fecha = fechaDePago(datos.data.fecha);
  if (!fecha) return { error: "Revisa la fecha del pago." };
  const f = await db.factura.findFirst({ where: { id: datos.data.id, profesionalId: profesional.id }, select: { id: true } });
  if (!f) return { error: "No encontramos esa factura." };
  const r = await registrarPago({
    facturaId: f.id,
    monto: Math.round(datos.data.monto * 100) / 100,
    fecha,
    formaPago: datos.data.forma,
    usuarioId: usuario.id,
    correo: datos.data.correo === "on",
  });
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: r.correo ? `Pago registrado y comprobante timbrado. Se lo mandamos a ${r.correo}.` : "Pago registrado y comprobante timbrado." };
}

export async function mandarPagoPorCorreo(_: EstadoCaso, form: FormData): Promise<EstadoCaso> {
  const { profesional } = await requerirProfesional("facturar");
  const pago = await db.pago.findFirst({
    where: { id: String(form.get("pagoId") ?? ""), factura: { profesionalId: profesional.id }, cancelado: null, uuidComplemento: { not: null } },
    select: { id: true },
  });
  if (!pago) return { error: "No encontramos ese pago." };
  const correo = z.email().safeParse(String(form.get("correo") ?? "").trim().toLowerCase());
  if (!correo.success) return { error: "Revisa el correo: no parece válido." };
  const r = await enviarPagoPorCorreo(pago.id, correo.data);
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: `Listo, se mandó a ${correo.data}.` };
}

export async function cancelarPagoAccion(_: EstadoCaso, form: FormData): Promise<EstadoCaso> {
  const { profesional } = await requerirProfesional("cancelar");
  const pago = await db.pago.findFirst({
    where: { id: String(form.get("pagoId") ?? ""), factura: { profesionalId: profesional.id } },
    select: { id: true },
  });
  if (!pago) return { error: "No encontramos ese pago." };
  const r = await cancelarPago(pago.id);
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: "Comprobante de pago cancelado. El saldo volvió a quedar pendiente." };
}

export async function cancelarFacturaAccion(_: EstadoCaso, form: FormData): Promise<EstadoCaso> {
  const { profesional } = await requerirProfesional("cancelar");
  const motivo = z.enum(["02", "03"]).safeParse(form.get("motivo"));
  if (!motivo.success) return { error: "Elige por qué la cancelas." };
  const f = await db.factura.findFirst({ where: { id: String(form.get("id") ?? ""), profesionalId: profesional.id }, select: { id: true } });
  if (!f) return { error: "No encontramos esa factura." };
  const r = await cancelarFactura(f.id, motivo.data);
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: r.estado === "cancelada" ? "Factura cancelada ante el SAT." : "Cancelación pedida: falta que tu paciente la acepte." };
}

/** Solo en el simulador: hace las veces del paciente que acepta o rechaza en el buzón tributario. */
export async function simularRespuestaCancelacion(_: EstadoCaso, form: FormData): Promise<EstadoCaso> {
  const { profesional } = await requerirProfesional("cancelar");
  const f = await db.factura.findFirst({
    where: { id: String(form.get("id") ?? ""), profesionalId: profesional.id, cancelacionSolicitada: { not: null } },
    select: { id: true, facturapiId: true },
  });
  if (!f || !esDePrueba(f)) return { error: "Esa factura no espera respuesta del simulador." };
  await respuestaDeCancelacion(f.id, form.get("acepto") === "si");
  refresh();
  return {};
}
