import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { requiereAceptacion, type MotivoCancelacion } from "../fiscal/cancelacion";
import { totalesDelCfdi, type CfdiEntrada, type CfdiPago } from "./cfdi";
import { comprobanteDeFactura, comprobanteDeGlobal, comprobanteDePago } from "./comprobante";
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

export type FacturaTimbrada = { id: string; uuid: string; fecha: Date; total: number };

/** «pendiente»: el receptor tiene que aceptarla en el portal del SAT. */
export type ResultadoCancelacion = { estado: "cancelada" | "pendiente" };

export interface ProveedorFacturacion {
  readonly nombre: "simulador" | "facturapi";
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
}

const simulador: ProveedorFacturacion = {
  nombre: "simulador",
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
};

export function proveedorFacturacion(): ProveedorFacturacion {
  const elegido = process.env.FACTURACION_PROVEEDOR ?? "simulador";
  if (elegido === "simulador") return simulador;
  throw new Error(`Proveedor de facturación «${elegido}» aún no disponible: FacturAPI se conecta en el bloque 11.`);
}
