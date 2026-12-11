import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { totalesDelCfdi, type CfdiEntrada } from "./cfdi";
import { comprobanteDeFactura } from "./comprobante";
import { revisarComprobante } from "./revision";
import { timbreSimulado, xmlCfdi } from "./xml";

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

export interface ProveedorFacturacion {
  readonly nombre: "simulador" | "facturapi";
  /** Una organización por profesional: separa sus timbres, sus sellos y sus datos. */
  crearOrganizacion(entrada: { profesionalId: string; nombre: string }): Promise<{ organizacionId: string }>;
  actualizarDatosFiscales(organizacionId: string, datos: DatosFiscalesEmisor): Promise<void>;
  /** Los sellos van directo al proveedor; Fissa no los guarda. */
  subirSellos(organizacionId: string, sellos: { cer: Buffer; key: Buffer; contrasena: string }): Promise<void>;
  /** Timbra el comprobante. Lanza ErrorTimbrado si lo rechaza. */
  timbrar(organizacionId: string, cfdi: CfdiEntrada): Promise<FacturaTimbrada>;
  /** El XML timbrado, tal como lo guarda el proveedor. */
  descargarXml(organizacionId: string, facturaId: string): Promise<string>;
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
  async descargarXml(organizacionId, facturaId) {
    // El simulador no guarda archivos: arma el XML con la factura guardada y un timbre de prueba
    // que siempre sale igual para el mismo folio fiscal.
    const f = await db.factura.findFirst({
      where: { facturapiId: facturaId, profesional: { facturapiOrgId: organizacionId } },
      include: { renglones: true, profesional: { select: { noCertificado: true } } },
    });
    if (!f?.uuid || !f.timbrada) throw new Error("Factura no encontrada en el simulador");
    return xmlCfdi(comprobanteDeFactura(f, f.profesional.noCertificado), timbreSimulado(f.uuid, f.timbrada));
  },
};

export function proveedorFacturacion(): ProveedorFacturacion {
  const elegido = process.env.FACTURACION_PROVEEDOR ?? "simulador";
  if (elegido === "simulador") return simulador;
  throw new Error(`Proveedor de facturación «${elegido}» aún no disponible: FacturAPI se conecta en el bloque 11.`);
}
