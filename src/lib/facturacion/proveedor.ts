import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { requiereAceptacion, type MotivoCancelacion } from "../fiscal/cancelacion";
import { totalesDelCfdi, type CfdiEntrada, type CfdiPago } from "./cfdi";
import { comprobanteDeFactura, comprobanteDeGlobal, comprobanteDePago } from "./comprobante";
import type { Prisma } from "@/generated/prisma/client";
import { cifrar, descifrar } from "@/lib/cifrado";
import {
  cancelarEnFacturapi,
  crearLlaveProduccion,
  crearOrganizacionFacturapi,
  datosFiscalesFacturapi,
  deIdGuardado,
  descargarXmlFacturapi,
  estadoCancelacionFacturapi,
  estadoOrganizacionFacturapi,
  hayLlaveDeUsuario,
  llavePruebasDeOrganizacion,
  modoFacturapi,
  subirSelloFacturapi,
  timbrarEnFacturapi,
  type EstadoOrganizacion,
  type ModoFacturapi,
} from "./facturapi";
export type { EstadoOrganizacion } from "./facturapi";
import { ErrorTimbrado, revisarComprobante, revisarPago } from "./revision";
import { timbreSimulado, xmlCfdi, xmlPago } from "./xml";

export { ErrorTimbrado } from "./revision";

// Capa de facturación: la app solo habla con esta interfaz. Mientras se construye, la atiende
// el simulador local (gratis); en el bloque 11 se agrega la versión FacturAPI sin tocar el resto.
// Se irá ampliando por bloque (timbrar, cancelar, complementos…).

export type DatosFiscalesEmisor = {
  rfc: string;
  razonSocial: string;
  regimenFiscal: string;
  cpFiscal: string;
};

export type FacturaTimbrada = {
  id: string;
  uuid: string;
  fecha: Date;
  total: number;
  /** Lo que dice el XML timbrado (FacturAPI): Fissa lo guarda tal cual para que el PDF coincida con el XML. */
  xml?: { emisor: { rfc: string; nombre: string; regimen: string }; lugarExpedicion: string; noCertificado: string };
};

/** «pendiente»: el receptor tiene que aceptarla en el portal del SAT. */
export type ResultadoCancelacion = { estado: "cancelada" | "pendiente" };
export type EstadoCancelacionPendiente = "cancelada" | "pendiente" | "rechazada" | "vigente";

export interface ProveedorFacturacion {
  readonly nombre: "simulador" | "facturapi";
  /** Si esa organización es de este proveedor y sirve para timbrar; si no, el alta crea una nueva. */
  esOrganizacionPropia(organizacionId: string): boolean;
  /** Una organización por profesional: separa sus timbres, sus sellos y sus datos. */
  crearOrganizacion(entrada: { profesionalId: string; nombre: string }): Promise<{ organizacionId: string }>;
  actualizarDatosFiscales(organizacionId: string, datos: DatosFiscalesEmisor): Promise<void>;
  /** Los sellos van directo al proveedor; Fissa no los guarda. */
  subirSellos(organizacionId: string, sellos: { cer: Buffer; key: Buffer; contrasena: string }): Promise<void>;
  /** Timbra el comprobante. Lanza ErrorTimbrado si lo rechaza. */
  timbrar(organizacionId: string, cfdi: CfdiEntrada): Promise<FacturaTimbrada>;
  /** Complemento de pago (CFDI tipo P). */
  timbrarPago(organizacionId: string, cfdi: CfdiPago): Promise<FacturaTimbrada>;
  /** El XML timbrado, tal como lo guarda el proveedor (factura, factura global o complemento). */
  descargarXml(organizacionId: string, facturaId: string): Promise<string>;
  /** Pide la cancelación al SAT. Con motivo 01 va el folio fiscal de la que la sustituye. */
  cancelar(organizacionId: string, facturaId: string, motivo: MotivoCancelacion, sustitucion?: string): Promise<ResultadoCancelacion>;
  /** Cómo va una cancelación pendiente; null si este proveedor no la consulta (el simulador responde con un botón). */
  consultarCancelacion(organizacionId: string, facturaId: string): Promise<EstadoCancelacionPendiente | null>;
}

const simulador: ProveedorFacturacion = {
  nombre: "simulador",
  esOrganizacionPropia: (id) => id.startsWith("sim_org_"),
  async crearOrganizacion() {
    return { organizacionId: `sim_org_${randomUUID()}` };
  },
  async actualizarDatosFiscales() {},
  async subirSellos() {
    // El simulador no guarda nada: la revisión real del .cer, .key y contraseña ya la hizo revisarSellos().
  },
  async timbrar(_organizacionId, cfdi) {
    revisarComprobante(cfdi);
    return { id: `sim_inv_${randomUUID()}`, uuid: randomUUID().toUpperCase(), fecha: new Date(), total: totalesDelCfdi(cfdi).total };
  },
  async timbrarPago(_organizacionId, cfdi) {
    revisarPago(cfdi);
    return { id: `sim_pay_${randomUUID()}`, uuid: randomUUID().toUpperCase(), fecha: new Date(), total: 0 };
  },
  async descargarXml(organizacionId, facturaId) {
    // El simulador no guarda archivos: arma el XML con lo guardado y un timbre de prueba
    // que siempre sale igual para el mismo folio fiscal.
    const delProfesional = { profesional: { facturapiOrgId: organizacionId } };
    const pago = await db.pago.findFirst({
      where: { facturapiId: facturaId, factura: delProfesional },
      include: { factura: { include: { renglones: true, profesional: { select: { noCertificado: true } } } } },
    });
    if (pago?.uuidComplemento && pago.timbrado) {
      return xmlPago(comprobanteDePago(pago, pago.factura, pago.factura.profesional.noCertificado), timbreSimulado(pago.uuidComplemento, pago.timbrado));
    }
    const global = await db.facturaGlobal.findFirst({
      where: { facturapiId: facturaId, ...delProfesional },
      include: { ventas: { include: { renglones: true } }, profesional: { select: { noCertificado: true } } },
    });
    if (global?.uuid && global.timbrada) {
      return xmlCfdi(comprobanteDeGlobal(global, global.ventas, global.profesional.noCertificado), timbreSimulado(global.uuid, global.timbrada));
    }
    const f = await db.factura.findFirst({
      where: { facturapiId: facturaId, ...delProfesional },
      include: { renglones: true, profesional: { select: { noCertificado: true } }, sustituye: { select: { uuid: true } } },
    });
    if (!f?.uuid || !f.timbrada) throw new Error("Factura no encontrada en el simulador");
    return xmlCfdi(comprobanteDeFactura(f, f.profesional.noCertificado, f.sustituye?.uuid), timbreSimulado(f.uuid, f.timbrada));
  },
  async cancelar(organizacionId, facturaId, motivo, sustitucion) {
    if (motivo === "01" && !sustitucion) throw new ErrorTimbrado("cancelar", "Para el motivo 01 hace falta la factura que la sustituye.");
    const delProfesional = { profesional: { facturapiOrgId: organizacionId } };
    // Globales y complementos (total 0) no piden aceptación; las facturas, según el monto y la fecha.
    const f = await db.factura.findFirst({ where: { facturapiId: facturaId, ...delProfesional } });
    if (f?.timbrada) {
      const pide = requiereAceptacion({ total: Number(f.total), receptorRfc: f.receptorRfc, timbrada: f.timbrada, ahora: new Date() });
      return { estado: pide ? "pendiente" : "cancelada" };
    }
    const existe =
      (await db.facturaGlobal.count({ where: { facturapiId: facturaId, ...delProfesional } })) +
      (await db.pago.count({ where: { facturapiId: facturaId, factura: delProfesional } }));
    if (!existe) throw new ErrorTimbrado("cancelar", "El SAT no encuentra ese comprobante.");
    return { estado: "cancelada" };
  },
  async consultarCancelacion() {
    return null;
  },
};

/** Organización única: sin llave de usuario de FacturAPI, todas las cuentas timbran con la misma organización. */
const ORGANIZACION_UNICA = "fapi_org_unica";
/** Una organización de FacturAPI propia del profesional (con la llave de usuario). */
const esOrganizacionFacturapi = (id: string) => id !== ORGANIZACION_UNICA && !id.startsWith("sim_");

async function guardarEstado(organizacionId: string, estado: EstadoOrganizacion) {
  await db.profesional.updateMany({
    where: { facturapiOrgId: organizacionId },
    data: { facturapiEstado: estado as unknown as Prisma.InputJsonValue, facturapiRevisado: new Date() },
  });
}

/**
 * La llave con que se habla con FacturAPI para esa organización en ese modo: la de su organización (cifrada en
 * Profesional) o, en la organización única, undefined (la del servidor). La Live se crea la primera vez que se usa.
 */
async function llaveDe(organizacionId: string, modo: ModoFacturapi): Promise<string | undefined> {
  if (!esOrganizacionFacturapi(organizacionId)) return undefined;
  return llaveDeOrganizacion(organizacionId, modo);
}

/** Para un comprobante ya timbrado: la llave de la organización con que se timbró (lo dice su id guardado). */
async function llaveDeComprobante(organizacionId: string, guardado: string): Promise<string | undefined> {
  const { modo, propia } = deIdGuardado(guardado);
  if (!propia) return undefined;
  if (!esOrganizacionFacturapi(organizacionId)) throw new Error("La factura se timbró con una organización propia que la cuenta ya no tiene.");
  return llaveDeOrganizacion(organizacionId, modo);
}

async function llaveDeOrganizacion(organizacionId: string, modo: ModoFacturapi): Promise<string> {
  const p = await db.profesional.findFirst({
    where: { facturapiOrgId: organizacionId },
    select: { id: true, facturapiLlave: true, facturapiLlaveProduccion: true },
  });
  if (!p) throw new Error("No hay una cuenta con esa organización de FacturAPI.");
  const guardada = modo === "produccion" ? p.facturapiLlaveProduccion : p.facturapiLlave;
  if (guardada) return revisarLlave(descifrar(guardada), modo);
  // Una llave Live solo se crea cuando Fissa está en producción de forma explícita.
  if (modo === "produccion" && modoFacturapi() !== "produccion") throw new Error("Fissa no está en producción: no se crea una llave Live.");
  const nueva = revisarLlave(modo === "produccion" ? await crearLlaveProduccion(organizacionId) : await llavePruebasDeOrganizacion(organizacionId), modo);
  await db.profesional.update({
    where: { id: p.id },
    data: modo === "produccion" ? { facturapiLlaveProduccion: cifrar(nueva) } : { facturapiLlave: cifrar(nueva) },
  });
  return nueva;
}

function revisarLlave(llave: string, modo: ModoFacturapi): string {
  if (modo === "pruebas" && !llave.startsWith("sk_test_")) throw new Error("La llave guardada para pruebas no es una llave Test.");
  if (modo === "produccion" && !llave.startsWith("sk_live_")) throw new Error("La llave guardada para producción no es una llave Live.");
  return llave;
}

/** Con llave de usuario, cada cuenta timbra con su propia organización: una de antes (simulador u organización única) no sirve. */
function exigirOrganizacionPropia(organizacionId: string) {
  if (hayLlaveDeUsuario() && !esOrganizacionFacturapi(organizacionId)) {
    throw new ErrorTimbrado(
      "organizacion",
      "Tu cuenta aún no está conectada al servicio de timbrado con tu RFC. Vuelve a subir tus sellos en Configuración → Datos fiscales y sellos.",
    );
  }
}

const facturapi: ProveedorFacturacion = {
  nombre: "facturapi",
  esOrganizacionPropia: (id) => (hayLlaveDeUsuario() ? esOrganizacionFacturapi(id) : id === ORGANIZACION_UNICA),
  async crearOrganizacion({ profesionalId, nombre }) {
    if (!hayLlaveDeUsuario()) return { organizacionId: ORGANIZACION_UNICA };
    const organizacionId = await crearOrganizacionFacturapi(`${nombre} · ${profesionalId.slice(-6)}`);
    // Su llave Test se guarda cifrada de una vez; la Live se crea hasta que se use en producción.
    const llave = revisarLlave(await llavePruebasDeOrganizacion(organizacionId), "pruebas");
    await db.profesional.update({
      where: { id: profesionalId },
      data: { facturapiOrgId: organizacionId, facturapiLlave: cifrar(llave), facturapiLlaveProduccion: null },
    });
    return { organizacionId };
  },
  async actualizarDatosFiscales(organizacionId, datos) {
    // En la organización única, el emisor es el de esa organización (en pruebas, el RFC de prueba de FacturAPI).
    if (!esOrganizacionFacturapi(organizacionId)) return;
    const estado = await datosFiscalesFacturapi(organizacionId, {
      nombreComercial: datos.razonSocial,
      razonSocial: datos.razonSocial,
      regimenFiscal: datos.regimenFiscal,
      codigoPostal: datos.cpFiscal,
    });
    await guardarEstado(organizacionId, estado);
  },
  async subirSellos(organizacionId, sellos) {
    // Van directo a FacturAPI y Fissa no los guarda. En la organización única, firma su propio sello.
    if (!esOrganizacionFacturapi(organizacionId)) return;
    await guardarEstado(organizacionId, await subirSelloFacturapi(organizacionId, sellos));
  },
  async timbrar(organizacionId, cfdi) {
    exigirOrganizacionPropia(organizacionId);
    const t = await timbrarEnFacturapi(cfdi, await llaveDe(organizacionId, modoFacturapi()));
    return { id: t.id, uuid: t.uuid, fecha: t.fecha, total: t.total, xml: t.datos };
  },
  async timbrarPago(organizacionId, cfdi) {
    exigirOrganizacionPropia(organizacionId);
    const t = await timbrarEnFacturapi(cfdi, await llaveDe(organizacionId, modoFacturapi()));
    return { id: t.id, uuid: t.uuid, fecha: t.fecha, total: 0, xml: t.datos };
  },
  async descargarXml(organizacionId, facturaId) {
    return descargarXmlFacturapi(facturaId, await llaveDeComprobante(organizacionId, facturaId));
  },
  async cancelar(organizacionId, facturaId, motivo, sustitucion) {
    if (motivo === "01" && !sustitucion) throw new ErrorTimbrado("cancelar", "Para el motivo 01 hace falta la factura que la sustituye.");
    const estado = await cancelarEnFacturapi(facturaId, motivo, sustitucion, await llaveDeComprobante(organizacionId, facturaId));
    if (estado === "cancelada" || estado === "pendiente") return { estado };
    throw new ErrorTimbrado("cancelar", "El SAT no aceptó la cancelación.");
  },
  async consultarCancelacion(organizacionId, facturaId) {
    return estadoCancelacionFacturapi(facturaId, await llaveDeComprobante(organizacionId, facturaId));
  },
};

/**
 * Cómo va la conexión de una cuenta con FacturAPI: si ya puede timbrar con su RFC en producción y qué pasos faltan.
 * null con el simulador, o si con llave de usuario aún no tiene su organización. Se guarda en la cuenta.
 */
export async function revisarConexionFacturapi(p: { id: string; facturapiOrgId: string | null }): Promise<EstadoOrganizacion | null> {
  if (proveedorFacturacion().nombre !== "facturapi") return null;
  const propia = p.facturapiOrgId && esOrganizacionFacturapi(p.facturapiOrgId);
  if (!propia && hayLlaveDeUsuario()) return null;
  const estado = await estadoOrganizacionFacturapi(propia ? p.facturapiOrgId : null);
  await db.profesional.update({
    where: { id: p.id },
    data: { facturapiEstado: estado as unknown as Prisma.InputJsonValue, facturapiRevisado: new Date() },
  });
  return estado;
}

/** Si la cuenta timbra con la organización única de Fissa (sin su propio RFC). */
export function usaOrganizacionUnica(): boolean {
  return proveedorFacturacion().nombre === "facturapi" && !hayLlaveDeUsuario();
}

/** El proveedor con el que se timbra lo nuevo (FACTURACION_PROVEEDOR: «simulador» o «facturapi»). */
export function proveedorFacturacion(): ProveedorFacturacion {
  const elegido = process.env.FACTURACION_PROVEEDOR ?? "simulador";
  if (elegido === "simulador") return simulador;
  if (elegido === "facturapi") {
    modoFacturapi(); // el modo de producción solo se activa con FACTURAPI_MODO=produccion
    return facturapi;
  }
  throw new Error(`Proveedor de facturación «${elegido}» no existe: usa «simulador» o «facturapi».`);
}

/** El proveedor que timbró un comprobante ya hecho: descargarlo o cancelarlo va con él aunque después se cambie. */
export function proveedorDe(facturapiId: string): ProveedorFacturacion {
  return facturapiId.startsWith("sim_") ? simulador : facturapi;
}
