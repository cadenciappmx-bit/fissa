import "server-only";
import { randomUUID } from "node:crypto";
import catalogos from "../../../data/sat/catalogos.json";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { calcularFactura, type EntradaMotor, type RenglonEntrada, type ResultadoMotor } from "@/lib/fiscal/motor";
import { datosCompletos, personaDeRfc } from "@/lib/pacientes/datos";
import { permisoParaFacturar } from "@/lib/plan-datos";
import { claveConEstimulo, decidirConcepto, INCLUIR_ARTICULO, indiceVigente, renglonDeDecision, resolucionesDe } from "@/lib/catalogo/servidor";
import { cancelarFactura } from "./cancelar";
import { construirCfdi, totalesDelCfdi } from "./cfdi";
import { enviarFacturaPorCorreo } from "./entregar";
import { sacarDeGlobal } from "./global";
import { ErrorTimbrado, proveedorFacturacion } from "./proveedor";

// Emisión de facturas: decide cada renglón con la edición vigente del catálogo, arma la entrada del
// motor con datos de la base, guarda y timbra. El servidor siempre vuelve a decidir y calcular: lo que
// manda la pantalla solo son cantidades, precios y descripciones.

type ProfesionalParaMotor = { id: string; regimenFiscal: string | null; titulo: string | null; cedula: string | null; sellosVencen: Date | null };
type ConsultorioParaMotor = { codigoPostal: string; zona: "GENERAL" | "FRONTERIZA_NORTE" | "FRONTERIZA_SUR"; avisoFronterizo: boolean; acuseEstimulo: string | null };
type PacienteParaMotor = {
  rfc: string | null;
  nombre: string;
  regimenFiscal: string | null;
  codigoPostal: string | null;
  usoCfdi: string | null;
};

export function emisorParaMotor(p: Pick<ProfesionalParaMotor, "regimenFiscal" | "cedula" | "sellosVencen">): EntradaMotor["emisor"] {
  return { regimen: p.regimenFiscal ?? "", cedula: p.cedula, sellosVencen: p.sellosVencen };
}

export function receptorParaMotor(p: PacienteParaMotor | null): EntradaMotor["receptor"] {
  if (!p || !datosCompletos(p)) return null;
  return {
    rfc: p.rfc!,
    nombre: p.nombre,
    regimen: p.regimenFiscal!,
    codigoPostal: p.codigoPostal!,
    persona: personaDeRfc(p.rfc) ?? "FISICA",
  };
}

export type Captura = { conceptoId: string | null; cantidad: number; precio: number | null; descripcion?: string };

/**
 * Renglones decididos con el catálogo vigente. Un concepto que no es de la cuenta o ya no existe
 * queda bloqueado (no se omite el cargo).
 */
export async function renglonesDeCaptura(profesional: ProfesionalParaMotor, capturas: Captura[], fecha = new Date()): Promise<RenglonEntrada[]> {
  const indice = await indiceVigente(fecha);
  const ids = capturas.map((c) => c.conceptoId).filter((x): x is string => Boolean(x));
  const [conceptos, resoluciones] = await Promise.all([
    db.conceptoPersonal.findMany({ where: { id: { in: ids }, profesionalId: profesional.id }, include: INCLUIR_ARTICULO }),
    resolucionesDe(profesional.id),
  ]);
  const porId = new Map(conceptos.map((c) => [c.id, c]));
  return capturas.map((cap) => {
    const c = cap.conceptoId ? porId.get(cap.conceptoId) : undefined;
    const precio = cap.precio ?? NaN;
    if (!c || !c.activo) {
      return {
        conceptoId: cap.conceptoId,
        descripcion: cap.descripcion || "Concepto",
        tipo: "SERVICIO" as const,
        iva: null,
        claveSat: null,
        unidad: null,
        claveConEstimulo: true,
        cantidad: cap.cantidad,
        precio,
        precioConIva: true,
        bloqueo: { motivo: "Este concepto ya no está activo en tu catálogo.", faltantes: [{ tipo: "QUITAR" as const, texto: "Quítalo o actívalo en tu catálogo.", href: "/app/catalogo" }] },
      };
    }
    const d = decidirConcepto(indice, profesional, c, resoluciones, fecha);
    return renglonDeDecision(d, c, { cantidad: cap.cantidad, precio, precioConIva: c.precioConIva, descripcion: cap.descripcion }, claveConEstimulo);
  });
}

export function calcular(args: {
  profesional: ProfesionalParaMotor;
  consultorio: ConsultorioParaMotor;
  paciente: PacienteParaMotor | null;
  renglones: RenglonEntrada[];
  pago: EntradaMotor["pago"];
  usoCfdi: string | null;
  ahora?: Date;
}): ResultadoMotor {
  return calcularFactura({
    emisor: emisorParaMotor(args.profesional),
    consultorio: args.consultorio,
    receptor: receptorParaMotor(args.paciente),
    renglones: args.renglones,
    pago: args.pago,
    usoCfdi: args.usoCfdi,
    usos: catalogos.usosCfdi,
    ahora: args.ahora ?? new Date(),
  });
}

/** Renglones listos para guardar en ConceptoFactura. */
export function renglonesParaGuardar(r: ResultadoMotor) {
  return r.renglones.map((x, orden) => ({
    orden,
    conceptoId: x.conceptoId ?? null,
    descripcion: x.descripcion,
    tipo: x.tipo,
    iva: x.iva!,
    claveSat: x.claveSat ?? "",
    unidad: x.unidad,
    cantidad: x.cantidad,
    precioCapturado: x.precio,
    precioConIva: x.precioConIva,
    valorUnitario: x.valorUnitario,
    importe: x.importe,
    tratamientoIva: x.tratamiento ?? "TASA_16",
    objetoImp: "02",
    ivaImporte: x.ivaImporte,
    tasaIsrRetenido: x.tasaIsrRetenido,
    isrRetenido: x.isrRetenido,
    tasaIvaRetenido: x.tasaIvaRetenido,
    ivaRetenido: x.ivaRetenido,
    // Copia de la decisión: el historial no cambia aunque cambien el catálogo o las preferencias
    conceptoRef: x.copia?.conceptoRef ?? null,
    edicion: x.copia?.edicion ?? null,
    perfilId: x.copia?.perfilId ?? null,
    control: x.copia?.control ?? null,
    reglas: x.copia?.reglas ?? [],
    decision: (x.copia?.decision ?? undefined) as Prisma.InputJsonValue | undefined,
  }));
}

export function totalesParaGuardar(r: ResultadoMotor) {
  return { subtotal: r.subtotal, ivaTrasladado: r.iva, isrRetenido: r.isrRetenido, ivaRetenido: r.ivaRetenido, total: r.total };
}

export type ResultadoTimbrado = { ok: true } | { ok: false; error: string };

/**
 * Timbra un borrador: vuelve a calcular con los datos actuales del paciente, aparta el folio del consultorio,
 * manda el comprobante y guarda el resultado. Si algo falla, el borrador se queda con el error para reintentar.
 */
export async function timbrarBorrador(facturaId: string): Promise<ResultadoTimbrado> {
  // Candado: solo una petición timbra a la vez (doble clic, o el paciente y el profesional al mismo tiempo).
  const candado = `timbrando:${randomUUID()}`;
  const tomado = await db.factura.updateMany({
    where: { id: facturaId, estado: "BORRADOR", facturapiId: null },
    data: { facturapiId: candado },
  });
  if (tomado.count !== 1) return { ok: false, error: "Esta factura ya se está timbrando o ya se timbró." };

  const soltar = async (error: string, avisos?: ResultadoMotor["avisos"]) => {
    await db.factura.update({
      where: { id: facturaId },
      data: { facturapiId: null, error, ...(avisos ? { avisos } : {}) },
    });
    return { ok: false as const, error };
  };

  const f = await db.factura.findUniqueOrThrow({
    where: { id: facturaId },
    include: {
      profesional: true,
      consultorio: true,
      paciente: true,
      sustituye: { select: { id: true, uuid: true, estado: true } },
      renglones: { orderBy: { orden: "asc" } },
    },
  });
  if (!f.paciente || !datosCompletos(f.paciente)) return soltar("Faltan los datos fiscales del paciente.");
  if (!f.profesional.facturapiOrgId) return soltar("Termina tu alta para poder timbrar.");
  // Sin plan vigente o con las facturas de la prueba usadas no se timbran facturas nuevas (rehacer una sí)
  if (!f.sustituye) {
    const permiso = await permisoParaFacturar(db, f.profesionalId);
    if (!permiso.ok) return soltar(permiso.mensaje);
  }

  // Un borrador se vuelve a decidir con el catálogo vigente y la cuenta tal como están hoy
  let renglones: RenglonEntrada[];
  try {
    renglones = await renglonesDeCaptura(
      f.profesional,
      f.renglones.map((x) => ({ conceptoId: x.conceptoId, cantidad: Number(x.cantidad), precio: Number(x.precioCapturado), descripcion: x.descripcion })),
    );
  } catch (e) {
    return soltar(e instanceof Error ? e.message : "No hay catálogo vigente.");
  }
  const r = calcular({
    profesional: f.profesional,
    consultorio: f.consultorio,
    paciente: f.paciente,
    renglones,
    pago: { forma: f.metodoPago === "PPD" ? null : (f.formaPago as EntradaMotor["pago"]["forma"]), pendiente: f.metodoPago === "PPD" },
    // Si se hizo antes de tener sus datos, el uso lo eligió el paciente en el link.
    usoCfdi: f.usoCfdi || f.paciente.usoCfdi,
  });
  if (!r.puedeTimbrar) return soltar(r.avisos.find((a) => a.nivel === "bloqueo")!.texto, r.avisos);

  // Folio del consultorio: se aparta antes de timbrar y se devuelve si el timbrado falla.
  const { folioSiguiente } = await db.consultorio.update({
    where: { id: f.consultorioId },
    data: { folioSiguiente: { increment: 1 } },
    select: { folioSiguiente: true },
  });
  const folio = folioSiguiente - 1;
  const devolverFolio = () =>
    db.consultorio.updateMany({ where: { id: f.consultorioId, folioSiguiente: folio + 1 }, data: { folioSiguiente: folio } });

  // El correo del paciente no se manda al proveedor: Fissa entrega la factura (un dato personal menos con terceros).
  const cfdi = construirCfdi(r, { serie: f.consultorio.serie, folio, lugarExpedicion: f.consultorio.codigoPostal });
  // Si corrige otra factura, va relacionada como sustitución (04) de la original.
  const sustituye = f.sustituye?.estado === "TIMBRADA" && f.sustituye.uuid ? f.sustituye : null;
  if (sustituye) cfdi.related_documents = [{ relationship: "04", documents: [sustituye.uuid!] }];
  if (totalesDelCfdi(cfdi).total !== r.total) {
    await devolverFolio();
    return soltar("Los totales no cuadran. Avísanos desde Ayuda para revisarlo.");
  }

  let timbrada;
  try {
    timbrada = await proveedorFacturacion().timbrar(f.profesional.facturapiOrgId, cfdi);
  } catch (e) {
    await devolverFolio();
    if (e instanceof ErrorTimbrado) return soltar(e.codigo === "organizacion" ? e.message : `El servicio de timbrado la rechazó: ${e.message}`);
    return soltar("No pudimos conectar con el servicio de timbrado. Intenta de nuevo en unos minutos.");
  }

  await db.$transaction([
    db.conceptoFactura.deleteMany({ where: { facturaId } }),
    db.factura.update({
      where: { id: facturaId },
      data: {
        estado: "TIMBRADA",
        serie: f.consultorio.serie,
        folio,
        uuid: timbrada.uuid,
        facturapiId: timbrada.id,
        timbrada: timbrada.fecha,
        error: null,
        avisos: r.avisos,
        cfdi,
        usoCfdi: r.usoCfdi,
        formaPago: r.formaPago,
        metodoPago: r.metodoPago,
        ...totalesParaGuardar(r),
        // Lo que dice el XML timbrado manda (con FacturAPI de pruebas, el emisor es su RFC de prueba).
        lugarExpedicion: timbrada.xml?.lugarExpedicion || f.consultorio.codigoPostal,
        emisorRfc: timbrada.xml?.emisor.rfc || f.profesional.rfc,
        emisorNombre: timbrada.xml?.emisor.nombre || f.profesional.razonSocial,
        emisorRegimen: timbrada.xml?.emisor.regimen || f.profesional.regimenFiscal,
        receptorRfc: r.receptor.rfc,
        receptorNombre: r.receptor.nombre,
        receptorRegimen: r.receptor.regimen,
        receptorCp: r.receptor.codigoPostal,
        noCertificado: timbrada.xml?.noCertificado || f.profesional.noCertificado,
        renglones: { create: renglonesParaGuardar(r) },
      },
    }),
  ]);
  // Ya timbrada la sustituta, se cancela la original (motivo 01). Si no se puede, el detalle lo dice y se reintenta.
  if (sustituye) await cancelarFactura(sustituye.id, "01");
  // Si era una venta de una factura global ya timbrada, la global se cancela (04) y se vuelve a expedir sin ella.
  if (f.facturaGlobalId) await sacarDeGlobal(facturaId);
  // Si se pidió, se manda por correo en cuanto se timbra; si falla, la factura queda timbrada y se reintenta desde su detalle.
  if (f.correoAlTimbrar && f.paciente.email) await enviarFacturaPorCorreo(facturaId, f.paciente.email);
  return { ok: true };
}
