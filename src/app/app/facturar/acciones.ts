"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { requerirProfesional } from "@/lib/auth";
import { permisoParaFacturar } from "@/lib/plan-datos";
import { db } from "@/lib/db";
import { SinCatalogo } from "@/lib/catalogo/servidor";
import { calcular, renglonesDeCaptura, renglonesParaGuardar, timbrarBorrador, totalesParaGuardar } from "@/lib/facturacion/emitir";
import type { Aviso, FormaDePago } from "@/lib/fiscal/motor";
import { datosCompletos } from "@/lib/pacientes/datos";
import { crearLinkPaciente, VIGENCIA_PREDETERMINADA } from "@/lib/pacientes/links";

export type EstadoFacturar = { error?: string; avisos?: Aviso[]; verificando?: boolean };

const esquema = z.object({
  accion: z.enum(["timbrar", "pedir-datos", "venta-publico"]),
  consultorioId: z.string().min(1),
  pacienteId: z.string().nullable(),
  renglones: z
    .array(
      z.object({
        conceptoId: z.string().min(1),
        cantidad: z.number().positive().max(9999),
        precio: z.number().nonnegative().max(9_999_999).nullable(), // vacío: el motor pide el precio
        descripcion: z.string().trim().max(1000),
      }),
    )
    .max(50),
  pago: z.object({ forma: z.enum(["01", "02", "03", "04", "28", "29"]).nullable(), pendiente: z.boolean() }),
  usoCfdi: z.string().max(4).nullable(),
  correo: z.boolean().default(false), // mandarla por correo al paciente en cuanto se timbre
  corrige: z.string().nullable().default(null), // factura que esta sustituye (cancelación con motivo 01)
  // Identificador de la captura: el mismo envío repetido (doble clic, reintento tras perder la conexión) nunca
  // crea ni timbra otra factura; lleva a la que ya existe.
  operacionId: z.string().uuid().nullable().default(null),
});

export type DatosFacturar = z.infer<typeof esquema>;

const destinoDe = (id: string, accion: DatosFacturar["accion"]) => `/app/facturas/${id}?${accion === "pedir-datos" ? "link=nuevo" : "nueva=1"}`;

/** El mismo envío llegó dos veces al mismo tiempo: la base rechaza la segunda (operacionId único). */
function esDuplicada(e: unknown) {
  return typeof e === "object" && e !== null && "code" in e && (e as { code: string }).code === "P2002";
}

async function crearUnaVez<T extends { id: string }>(datos: DatosFacturar, crear: () => Promise<T>): Promise<T> {
  try {
    return await crear();
  } catch (e) {
    if (datos.operacionId && esDuplicada(e)) {
      const previa = await db.factura.findUnique({ where: { operacionId: datos.operacionId }, select: { id: true } });
      if (previa) redirect(destinoDe(previa.id, datos.accion));
    }
    throw e;
  }
}

export type EstadoOperacion = { estado: "no-existe" } | { estado: "en-curso" } | { estado: "lista"; href: string };

/**
 * Si se perdió la respuesta del timbrado (conexión, servidor), la pantalla pregunta por la operación en lugar de
 * volver a emitir: «lista» cuando ya terminó (timbrada, con error o guardada), «en-curso» mientras se timbra.
 */
export async function estadoOperacion(operacionId: string): Promise<EstadoOperacion> {
  const { profesional } = await requerirProfesional("facturar");
  if (!z.string().uuid().safeParse(operacionId).success) return { estado: "no-existe" };
  const f = await db.factura.findFirst({
    where: { operacionId, profesionalId: profesional.id },
    select: { id: true, estado: true, error: true, facturapiId: true, usoCfdi: true },
  });
  if (!f) return { estado: "no-existe" };
  if (f.estado === "BORRADOR" && !f.error && f.facturapiId?.startsWith("timbrando:")) return { estado: "en-curso" };
  return { estado: "lista", href: `/app/facturas/${f.id}${f.estado === "BORRADOR" && f.usoCfdi === "" ? "" : "?nueva=1"}` };
}

export async function facturar(_: EstadoFacturar, form: FormData): Promise<EstadoFacturar> {
  const { usuario, profesional } = await requerirProfesional("facturar");
  if (profesional.pasoAlta < 4) return { error: "Termina tu alta para poder facturar." };

  let datos: DatosFacturar;
  try {
    datos = esquema.parse(JSON.parse(String(form.get("datos") ?? "")));
  } catch {
    return { error: "No entendimos la factura. Recarga la página e intenta de nuevo." };
  }

  if (datos.operacionId) {
    const previa = await db.factura.findUnique({ where: { operacionId: datos.operacionId }, select: { id: true, profesionalId: true } });
    if (previa) {
      if (previa.profesionalId !== profesional.id) return { error: "No entendimos la factura. Recarga la página e intenta de nuevo." };
      redirect(destinoDe(previa.id, datos.accion));
    }
  }

  // Con el plan vencido no se hacen facturas nuevas; corregir una ya timbrada sí (es una obligación).
  if (!datos.corrige) {
    const permiso = await permisoParaFacturar(db, profesional.id);
    if (!permiso.ok) return { error: permiso.mensaje };
  }

  const emisor = await db.profesional.findUniqueOrThrow({ where: { id: profesional.id } });
  const consultorio = await db.consultorio.findFirst({ where: { id: datos.consultorioId, profesionalId: profesional.id, activo: true } });
  if (!consultorio) return { error: "Elige uno de tus consultorios." };

  const ventaPublico = datos.accion === "venta-publico";
  const original = datos.corrige
    ? await db.factura.findFirst({
        where: { id: datos.corrige, profesionalId: profesional.id, estado: "TIMBRADA", cancelacionSolicitada: null },
        include: { sustituta: { select: { id: true, estado: true } } },
      })
    : null;
  if (datos.corrige) {
    if (!original || ventaPublico) return { error: "Esa factura ya no se puede rehacer: puede que ya esté cancelada." };
    if (original.sustituta && original.sustituta.estado !== "BORRADOR")
      return { error: "Esa factura ya tiene una factura que la sustituye." };
  }
  const paciente = ventaPublico || !datos.pacienteId
    ? null
    : await db.paciente.findFirst({ where: { id: datos.pacienteId, profesionalId: profesional.id } });
  if (!ventaPublico && !paciente) return { error: "Elige a quién le facturas." };
  const completo = paciente ? datosCompletos(paciente) : false;
  if (datos.accion === "timbrar" && !completo) return { error: "A este paciente le faltan sus datos fiscales: pídeselos por link." };

  // El servidor vuelve a decidir cada renglón con el catálogo vigente: lo que mande la pantalla no se confía.
  let renglones;
  try {
    renglones = await renglonesDeCaptura(emisor, datos.renglones);
  } catch (e) {
    if (e instanceof SinCatalogo) return { error: e.message };
    throw e;
  }

  const pago = { forma: datos.pago.forma as FormaDePago | null, pendiente: datos.pago.pendiente };
  const r = calcular({
    profesional: emisor,
    consultorio,
    // Para pedir datos aún no hay receptor: se revisa todo lo demás como si fuera una persona que no deduce.
    paciente:
      datos.accion === "pedir-datos"
        ? { rfc: "XEXX010101000", nombre: paciente!.nombre, regimenFiscal: "605", codigoPostal: consultorio.codigoPostal, usoCfdi: "S01" }
        : paciente,
    renglones,
    pago,
    usoCfdi: datos.accion === "pedir-datos" ? "S01" : datos.usoCfdi,
  });
  const bloqueos = r.avisos.filter((a) => a.nivel === "bloqueo");
  if (bloqueos.length) return { error: bloqueos[0].texto, avisos: r.avisos };

  const base = {
    operacionId: datos.operacionId,
    profesionalId: profesional.id,
    consultorioId: consultorio.id,
    creadoPorId: usuario.id,
    formaPago: r.formaPago,
    metodoPago: r.metodoPago,
    lugarExpedicion: consultorio.codigoPostal,
    avisos: r.avisos,
    ...totalesParaGuardar(r),
    renglones: { create: renglonesParaGuardar(r) },
  };

  if (ventaPublico) {
    // Se guarda como venta al público: se timbra dentro de la factura global (bloque 7).
    const venta = await crearUnaVez(datos, () => db.factura.create({
      data: {
        ...base,
        estado: "VENTA_PUBLICO",
        usoCfdi: "S01",
        receptorRfc: r.receptor.rfc,
        receptorNombre: r.receptor.nombre,
        receptorRegimen: r.receptor.regimen,
        receptorCp: r.receptor.codigoPostal,
      },
    }));
    redirect(`/app/facturas/${venta.id}?nueva=1`);
  }

  const borrador = await crearUnaVez(datos, () =>
    db.factura.create({
      data: {
        ...base,
        estado: "BORRADOR",
        pacienteId: paciente!.id,
        usoCfdi: datos.accion === "pedir-datos" ? "" : r.usoCfdi,
        correoAlTimbrar: datos.correo,
      },
    }),
  );
  if (original) {
    // Un intento anterior de rehacerla que se quedó en borrador se descarta.
    if (original.sustituta) await db.factura.deleteMany({ where: { id: original.sustituta.id, estado: "BORRADOR", facturapiId: null } });
    await db.factura.update({ where: { id: original.id }, data: { sustitutaId: borrador.id } });
  }

  if (datos.accion === "pedir-datos") {
    await crearLinkPaciente(profesional.id, paciente!.id, VIGENCIA_PREDETERMINADA, borrador.id);
    redirect(`/app/facturas/${borrador.id}?link=nuevo`);
  }

  await timbrarBorrador(borrador.id);
  redirect(`/app/facturas/${borrador.id}?nueva=1`);
}

/** Desde el detalle de un borrador: volver a intentar el timbrado. */
export async function reintentarTimbrado(_: EstadoFacturar, form: FormData): Promise<EstadoFacturar> {
  const { profesional } = await requerirProfesional("facturar");
  const factura = await db.factura.findFirst({ where: { id: String(form.get("id") ?? ""), profesionalId: profesional.id, estado: "BORRADOR" } });
  if (!factura) return { error: "Esa factura ya no está pendiente." };
  const r = await timbrarBorrador(factura.id);
  refresh();
  return r.ok ? {} : { error: r.error };
}

/** Un borrador que no se timbró se puede descartar. */
export async function descartarBorrador(_: EstadoFacturar, form: FormData): Promise<EstadoFacturar> {
  const { profesional } = await requerirProfesional("facturar");
  // Si era una venta al público que se iba a pasar a nombre de un paciente, vuelve a ser venta al público.
  const regresada = await db.factura.updateMany({
    where: { id: String(form.get("id") ?? ""), profesionalId: profesional.id, estado: "BORRADOR", facturapiId: null, deVentaPublico: true },
    data: {
      estado: "VENTA_PUBLICO",
      pacienteId: null,
      usoCfdi: "S01",
      deVentaPublico: false,
      error: null,
      correoAlTimbrar: false,
      receptorRfc: "XAXX010101000",
      receptorNombre: "PUBLICO EN GENERAL",
      receptorRegimen: "616",
    },
  });
  if (regresada.count === 1) {
    await db.linkPaciente.deleteMany({ where: { facturaId: String(form.get("id")), usado: null } });
    redirect(`/app/facturas/${String(form.get("id"))}`);
  }
  const borrado = await db.factura.deleteMany({
    where: { id: String(form.get("id") ?? ""), profesionalId: profesional.id, estado: "BORRADOR", facturapiId: null },
  });
  if (borrado.count !== 1) return { error: "No se pudo descartar: puede que ya se esté timbrando." };
  redirect("/app/facturas?descartada=1");
}
