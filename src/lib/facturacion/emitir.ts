import "server-only";
import { randomUUID } from "node:crypto";
import catalogos from "../../../data/sat/catalogos.json";
import { db } from "@/lib/db";
import { calcularFactura, type EntradaMotor, type RenglonEntrada, type ResultadoMotor } from "@/lib/fiscal/motor";
import { datosCompletos, personaDeRfc } from "@/lib/pacientes/datos";
import { profesionPorClave } from "@/lib/profesiones";
import { notaParaProfesional } from "@/lib/fiscal/notas";
import { buscarClave } from "@/lib/sat/claves";
import { cancelarFactura } from "./cancelar";
import { construirCfdi, totalesDelCfdi } from "./cfdi";
import { enviarFacturaPorCorreo } from "./entregar";
import { sacarDeGlobal } from "./global";
import { ErrorTimbrado, proveedorFacturacion } from "./proveedor";

// Emisión de facturas: arma la entrada del motor con datos de la base, guarda y timbra.
// El servidor siempre vuelve a calcular: lo que manda la pantalla solo son cantidades, precios y descripciones.

type ProfesionalParaMotor = { regimenFiscal: string | null; profesion: string; sellosVencen: Date | null };
type ConsultorioParaMotor = { codigoPostal: string; zona: "GENERAL" | "FRONTERIZA_NORTE" | "FRONTERIZA_SUR"; avisoFronterizo: boolean };
type PacienteParaMotor = {
  rfc: string | null;
  nombre: string;
  regimenFiscal: string | null;
  codigoPostal: string | null;
  usoCfdi: string | null;
};

export function emisorParaMotor(p: ProfesionalParaMotor): EntradaMotor["emisor"] {
  return {
    regimen: p.regimenFiscal ?? "",
    profesion: p.profesion,
    tituloMedico: profesionPorClave(p.profesion)?.tituloMedico ?? false,
    sellosVencen: p.sellosVencen,
  };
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

/** Datos del renglón que vienen del catálogo (no de la pantalla). */
export type ConceptoParaRenglon = {
  id: string;
  nombre: string;
  tipo: RenglonEntrada["tipo"];
  iva: RenglonEntrada["iva"];
  claveSat: string | null;
  unidad: string | null;
  precioConIva: boolean;
  maestro: { confianza: string; nota: string } | null;
};

export function renglonDeConcepto(
  c: ConceptoParaRenglon,
  captura: { cantidad: number; precio: number; descripcion?: string },
): RenglonEntrada {
  const clave = buscarClave(c.claveSat);
  return {
    conceptoId: c.id,
    descripcion: captura.descripcion?.trim() || c.nombre,
    tipo: c.tipo,
    iva: c.iva,
    claveSat: c.claveSat,
    unidad: c.unidad,
    claveConEstimulo: c.claveSat ? (clave ? clave.estimuloFronterizo : null) : true,
    cantidad: captura.cantidad,
    precio: captura.precio,
    precioConIva: c.precioConIva,
    porVerificar: c.maestro?.confianza === "POR_VERIFICAR" ? notaParaProfesional(c.maestro.nota) : null,
  };
}

export function calcular(args: {
  profesional: ProfesionalParaMotor;
  consultorio: ConsultorioParaMotor;
  paciente: PacienteParaMotor | null;
  renglones: RenglonEntrada[];
  pago: EntradaMotor["pago"];
  usoCfdi: string | null;
}): ResultadoMotor {
  return calcularFactura({
    emisor: emisorParaMotor(args.profesional),
    consultorio: args.consultorio,
    receptor: receptorParaMotor(args.paciente),
    renglones: args.renglones,
    pago: args.pago,
    usoCfdi: args.usoCfdi,
    usos: catalogos.usosCfdi,
    ahora: new Date(),
  });
}

/** Renglones listos para guardar en ConceptoFactura. */
export function renglonesParaGuardar(r: ResultadoMotor) {
  return r.renglones.map((x, orden) => ({
    orden,
    conceptoId: x.conceptoId ?? null,
    descripcion: x.descripcion,
    tipo: x.tipo,
    iva: x.iva,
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
      renglones: { orderBy: { orden: "asc" }, include: { concepto: { include: { maestro: { select: { confianza: true, nota: true } } } } } },
    },
  });
  if (!f.paciente || !datosCompletos(f.paciente)) return soltar("Faltan los datos fiscales del paciente.");
  if (!f.profesional.facturapiOrgId) return soltar("Termina tu alta para poder timbrar.");

  const renglones: RenglonEntrada[] = f.renglones.map((x) => {
    const clave = buscarClave(x.claveSat);
    return {
      conceptoId: x.conceptoId,
      descripcion: x.descripcion,
      tipo: x.tipo,
      iva: x.iva,
      claveSat: x.claveSat || null,
      unidad: x.unidad || null,
      claveConEstimulo: x.claveSat ? (clave ? clave.estimuloFronterizo : null) : true,
      cantidad: Number(x.cantidad),
      precio: Number(x.precioCapturado),
      precioConIva: x.precioConIva,
      porVerificar: x.concepto?.maestro?.confianza === "POR_VERIFICAR" ? notaParaProfesional(x.concepto.maestro.nota) : null,
    };
  });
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

  const cfdi = construirCfdi(r, { serie: f.consultorio.serie, folio, email: f.paciente.email });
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
    if (e instanceof ErrorTimbrado) return soltar(`El servicio de timbrado la rechazó: ${e.message}`);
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
        lugarExpedicion: f.consultorio.codigoPostal,
        emisorRfc: f.profesional.rfc,
        emisorNombre: f.profesional.razonSocial,
        emisorRegimen: f.profesional.regimenFiscal,
        receptorRfc: r.receptor.rfc,
        receptorNombre: r.receptor.nombre,
        receptorRegimen: r.receptor.regimen,
        receptorCp: r.receptor.codigoPostal,
        noCertificado: f.profesional.noCertificado,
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
