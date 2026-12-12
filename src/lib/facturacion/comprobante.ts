// De la factura guardada a los datos del comprobante (para el XML del simulador y el PDF).
import type { ConceptoFactura, Factura } from "@/generated/prisma/client";
import { r2, sumaPorTasa } from "../fiscal/motor";
import { TASA, type TratamientoIva } from "../fiscal/iva";
import type { DatosComprobante, DatosPago, ImpuestosDocumento, RenglonComprobante } from "./xml";

export type FacturaConRenglones = Factura & { renglones: ConceptoFactura[] };

export function comprobanteDeFactura(
  f: FacturaConRenglones,
  noCertificadoActual?: string | null,
  sustituye?: string | null,
): DatosComprobante {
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
    ...(sustituye ? { relacionados: { tipoRelacion: "04", uuids: [sustituye] } } : {}),
  };
}

// ——— Factura global ———

export type VentaParaGlobal = {
  id: string;
  creado: Date;
  formaPago: string;
  total: { toString(): string };
  renglones: ConceptoFactura[];
};

/** Número de ticket de una venta al público (NoIdentificacion en la global): corto, único y fácil de buscar. */
export function ticketDeVenta(v: { id: string }): string {
  return v.id.slice(-8).toUpperCase();
}

/**
 * Cada venta va como un concepto «Venta» con clave 01010101 y unidad ACT (guía del SAT). Si una venta
 * tiene renglones con distinto IVA, va un concepto por tasa con el mismo número de ticket.
 */
export function renglonesDeGlobal(ventas: VentaParaGlobal[]): RenglonComprobante[] {
  const r6 = (n: number) => Math.round(n * 1e6) / 1e6;
  const renglones: RenglonComprobante[] = [];
  for (const v of [...ventas].sort((a, b) => a.creado.getTime() - b.creado.getTime() || a.id.localeCompare(b.id))) {
    const porTasa = new Map<TratamientoIva, { importe: number }>();
    for (const r of v.renglones) {
      const g = porTasa.get(r.tratamientoIva) ?? { importe: 0 };
      g.importe += Number(r.importe);
      porTasa.set(r.tratamientoIva, g);
    }
    for (const tratamiento of ["TASA_16", "TASA_8", "TASA_0", "EXENTO"] as const) {
      const g = porTasa.get(tratamiento);
      if (!g) continue;
      const importe = r6(g.importe);
      renglones.push({
        claveSat: "01010101",
        cantidad: 1,
        unidad: "ACT",
        descripcion: "Venta",
        noIdentificacion: ticketDeVenta(v),
        valorUnitario: importe,
        importe,
        tratamiento,
        // El IVA del concepto se calcula sobre su base, como lo revisa el SAT (puede variar en millonésimas contra la suma de los renglones).
        ivaImporte: tratamiento === "EXENTO" ? 0 : r6(importe * TASA[tratamiento]),
        tasaIsrRetenido: 0,
        isrRetenido: 0,
        tasaIvaRetenido: 0,
        ivaRetenido: 0,
      });
    }
  }
  return renglones;
}

/** La forma de pago de la global: la de mayor importe entre sus ventas. */
export function formaPagoDeGlobal(ventas: Pick<VentaParaGlobal, "formaPago" | "total">[]): string {
  const suma = new Map<string, number>();
  for (const v of ventas) suma.set(v.formaPago, (suma.get(v.formaPago) ?? 0) + Number(v.total.toString()));
  return [...suma.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "01";
}

/** Totales de la global calculados igual que los del motor (traslados sumados por tasa). */
export function totalesDeGlobal(renglones: RenglonComprobante[]) {
  const subtotal = r2(renglones.reduce((s, r) => s + r.importe, 0));
  const iva = sumaPorTasa(renglones.map((r) => [r.tratamiento === "EXENTO" ? 0 : TASA[r.tratamiento], r.ivaImporte]));
  return { subtotal, iva, total: r2(subtotal + iva) };
}

export type GlobalGuardada = {
  serie: string | null;
  folio: number | null;
  timbrada: Date | null;
  creado: Date;
  lugarExpedicion: string | null;
  noCertificado: string | null;
  emisorRfc: string | null;
  emisorNombre: string | null;
  emisorRegimen: string | null;
  periodicidad: keyof typeof CLAVE_PERIODICIDAD;
  meses: string;
  anio: number;
  /** Los conceptos tal como se timbraron; mientras no se timbre se arman con las ventas. */
  renglones?: unknown;
  formaPago?: string | null;
};

export const CLAVE_PERIODICIDAD = { DIARIA: "01", SEMANAL: "02", QUINCENAL: "03", MENSUAL: "04", BIMESTRAL: "05" } as const;

export function comprobanteDeGlobal(g: GlobalGuardada, ventas: VentaParaGlobal[], noCertificadoActual?: string | null): DatosComprobante {
  const renglones = Array.isArray(g.renglones) ? (g.renglones as RenglonComprobante[]) : renglonesDeGlobal(ventas);
  const { subtotal, total } = totalesDeGlobal(renglones);
  return {
    serie: g.serie ?? "",
    folio: g.folio ?? 0,
    fecha: g.timbrada ?? g.creado,
    lugarExpedicion: g.lugarExpedicion ?? "",
    formaPago: g.formaPago ?? formaPagoDeGlobal(ventas),
    metodoPago: "PUE",
    usoCfdi: "S01",
    noCertificado: g.noCertificado ?? noCertificadoActual ?? "",
    emisor: { rfc: g.emisorRfc ?? "", nombre: g.emisorNombre ?? "", regimen: g.emisorRegimen ?? "" },
    receptor: { rfc: "XAXX010101000", nombre: "PUBLICO EN GENERAL", regimen: "616", codigoPostal: g.lugarExpedicion ?? "" },
    renglones,
    subtotal,
    total,
    global: { periodicidad: CLAVE_PERIODICIDAD[g.periodicidad], meses: g.meses, anio: g.anio },
  };
}

// ——— Complemento de pago ———

/** Impuestos de una factura agrupados como en su XML, para repartirlos en cada pago. */
export function impuestosDeDocumento(renglones: RenglonComprobante[]): ImpuestosDocumento {
  const traslados = new Map<TratamientoIva, { base: number; importe: number }>();
  const retenciones = new Map<string, { impuesto: "001" | "002"; tasa: number; base: number; importe: number }>();
  for (const r of renglones) {
    const t = traslados.get(r.tratamiento) ?? { base: 0, importe: 0 };
    t.base += r.importe;
    t.importe += r.ivaImporte;
    traslados.set(r.tratamiento, t);
    for (const [impuesto, tasa, importe] of [
      ["001", r.tasaIsrRetenido, r.isrRetenido],
      ["002", r.tasaIvaRetenido, r.ivaRetenido],
    ] as const) {
      if (!(importe > 0)) continue;
      const clave = `${impuesto}:${tasa}`;
      const g = retenciones.get(clave) ?? { impuesto, tasa, base: 0, importe: 0 };
      g.base += r.importe;
      g.importe += importe;
      retenciones.set(clave, g);
    }
  }
  return {
    traslados: (["TASA_16", "TASA_8", "TASA_0", "EXENTO"] as const)
      .filter((t) => traslados.has(t))
      .map((t) => ({ tratamiento: t, base: traslados.get(t)!.base, importe: t === "EXENTO" ? 0 : traslados.get(t)!.importe })),
    retenciones: [...retenciones.values()],
  };
}

export type PagoGuardado = {
  serie: string | null;
  folio: number | null;
  timbrado: Date | null;
  creado: Date;
  lugarExpedicion: string | null;
  noCertificado: string | null;
  fecha: Date;
  formaPago: string;
  monto: { toString(): string };
  parcialidad: number;
  saldoAnterior: { toString(): string };
  saldoInsoluto: { toString(): string };
};

export function comprobanteDePago(p: PagoGuardado, f: FacturaConRenglones, noCertificadoActual?: string | null): DatosPago {
  const factura = comprobanteDeFactura(f);
  return {
    serie: p.serie ?? "",
    folio: p.folio ?? 0,
    fecha: p.timbrado ?? p.creado,
    lugarExpedicion: p.lugarExpedicion ?? factura.lugarExpedicion,
    noCertificado: p.noCertificado ?? noCertificadoActual ?? "",
    emisor: factura.emisor,
    receptor: factura.receptor,
    fechaPago: p.fecha,
    formaPago: p.formaPago,
    monto: Number(p.monto.toString()),
    documento: {
      uuid: f.uuid ?? "",
      serie: factura.serie,
      folio: factura.folio,
      total: factura.total,
      parcialidad: p.parcialidad,
      saldoAnterior: Number(p.saldoAnterior.toString()),
      pagado: Number(p.monto.toString()),
      saldoInsoluto: Number(p.saldoInsoluto.toString()),
      impuestos: impuestosDeDocumento(factura.renglones),
    },
  };
}
