// De la factura guardada a los datos del comprobante (para el XML del simulador y el PDF).
import type { ConceptoFactura, Factura } from "@/generated/prisma/client";
import type { DatosComprobante } from "./xml";

export type FacturaConRenglones = Factura & { renglones: ConceptoFactura[] };

export function comprobanteDeFactura(f: FacturaConRenglones, noCertificadoActual?: string | null): DatosComprobante {
  if (f.estado !== "TIMBRADA" && f.estado !== "CANCELADA") throw new Error("La factura no está timbrada");
  return {
    serie: f.serie ?? "",
    folio: f.folio ?? 0,
    fecha: f.timbrada ?? f.creado,
    lugarExpedicion: f.lugarExpedicion ?? "",
    formaPago: f.formaPago,
    metodoPago: f.metodoPago,
    usoCfdi: f.usoCfdi,
    noCertificado: f.noCertificado ?? noCertificadoActual ?? "",
    emisor: { rfc: f.emisorRfc ?? "", nombre: f.emisorNombre ?? "", regimen: f.emisorRegimen ?? "" },
    receptor: { rfc: f.receptorRfc ?? "", nombre: f.receptorNombre ?? "", regimen: f.receptorRegimen ?? "", codigoPostal: f.receptorCp ?? "" },
    renglones: [...f.renglones]
      .sort((a, b) => a.orden - b.orden)
      .map((r) => ({
        claveSat: r.claveSat,
        cantidad: Number(r.cantidad),
        unidad: r.unidad,
        descripcion: r.descripcion,
        valorUnitario: Number(r.valorUnitario),
        importe: Number(r.importe),
        tratamiento: r.tratamientoIva,
        ivaImporte: Number(r.ivaImporte),
        tasaIsrRetenido: Number(r.tasaIsrRetenido),
        isrRetenido: Number(r.isrRetenido),
        tasaIvaRetenido: Number(r.tasaIvaRetenido),
        ivaRetenido: Number(r.ivaRetenido),
      })),
    subtotal: Number(f.subtotal),
    total: Number(f.total),
  };
}
