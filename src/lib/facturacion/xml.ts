// XML del CFDI 4.0 y lectura de su timbre. Funciones puras (sin base de datos).
// En producción el XML lo da FacturAPI; aquí lo arma el simulador con un timbre de prueba,
// y la representación impresa (PDF) lee el timbre de cualquiera de los dos.
import { createHash } from "node:crypto";
import { r2 } from "../fiscal/motor";
import { TASA, type TratamientoIva } from "../fiscal/iva";

export type RenglonComprobante = {
  claveSat: string;
  cantidad: number;
  unidad: string;
  descripcion: string;
  valorUnitario: number;
  importe: number;
  tratamiento: TratamientoIva;
  ivaImporte: number;
  tasaIsrRetenido: number;
  isrRetenido: number;
  tasaIvaRetenido: number;
  ivaRetenido: number;
  /** Número del ticket en la factura global (NoIdentificacion). */
  noIdentificacion?: string;
};

/** Periodicidad de la factura global (c_Periodicidad). */
export type ClavePeriodicidad = "01" | "02" | "03" | "04" | "05";

export type DatosComprobante = {
  serie: string;
  folio: number;
  fecha: Date;
  lugarExpedicion: string;
  formaPago: string;
  metodoPago: "PUE" | "PPD";
  usoCfdi: string;
  noCertificado: string;
  emisor: { rfc: string; nombre: string; regimen: string };
  receptor: { rfc: string; nombre: string; regimen: string; codigoPostal: string };
  renglones: RenglonComprobante[];
  subtotal: number;
  total: number;
  /** Factura global: periodo que ampara (InformacionGlobal). */
  global?: { periodicidad: ClavePeriodicidad; meses: string; anio: number };
  /** CFDI relacionados, por ejemplo 04 (sustitución) con el folio fiscal de la factura que reemplaza. */
  relacionados?: { tipoRelacion: string; uuids: string[] };
};

export type Timbre = {
  uuid: string;
  fechaTimbrado: string; // como viene en el XML: AAAA-MM-DDThh:mm:ss
  selloCfd: string;
  selloSat: string;
  noCertificadoSat: string;
  rfcProvCertif: string;
};

const x = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const d2 = (n: number) => n.toFixed(2);
const d6 = (n: number) => n.toFixed(6);
const cantidad = (n: number) => String(Number(n.toFixed(6)));

/** Fecha y hora de la Ciudad de México sin zona, como la pide el CFDI. */
export function fechaCfdi(fecha: Date): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Mexico_City",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(fecha)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}

/** Resumen de impuestos como lo pide el CFDI: traslados por impuesto, factor y tasa; retenciones por impuesto. */
export function resumenImpuestos(renglones: RenglonComprobante[]) {
  const grupos = new Map<TratamientoIva, { base: number; importe: number }>();
  let isr = 0;
  let ivaRet = 0;
  for (const r of renglones) {
    const g = grupos.get(r.tratamiento) ?? { base: 0, importe: 0 };
    g.base += r.importe;
    g.importe += r.ivaImporte;
    grupos.set(r.tratamiento, g);
    isr += r.isrRetenido;
    ivaRet += r.ivaRetenido;
  }
  const orden: TratamientoIva[] = ["TASA_16", "TASA_8", "TASA_0", "EXENTO"];
  const traslados = orden
    .filter((t) => grupos.has(t))
    .map((t) => ({ tratamiento: t, base: r2(grupos.get(t)!.base), importe: t === "EXENTO" ? null : r2(grupos.get(t)!.importe) }));
  const conTasa = traslados.filter((t) => t.importe !== null);
  const retenciones = [
    ...(isr > 0 ? [{ impuesto: "001" as const, importe: r2(isr) }] : []),
    ...(ivaRet > 0 ? [{ impuesto: "002" as const, importe: r2(ivaRet) }] : []),
  ];
  return {
    traslados,
    totalTrasladados: conTasa.length ? r2(conTasa.reduce((s, t) => s + t.importe!, 0)) : null,
    retenciones,
    totalRetenidos: retenciones.length ? r2(retenciones.reduce((s, t) => s + t.importe, 0)) : null,
  };
}

function trasladoConcepto(r: RenglonComprobante) {
  if (r.tratamiento === "EXENTO") return `<cfdi:Traslado Base="${d6(r.importe)}" Impuesto="002" TipoFactor="Exento"/>`;
  return `<cfdi:Traslado Base="${d6(r.importe)}" Impuesto="002" TipoFactor="Tasa" TasaOCuota="${d6(TASA[r.tratamiento])}" Importe="${d6(r.ivaImporte)}"/>`;
}

export function xmlCfdi(d: DatosComprobante, t: Timbre): string {
  const res = resumenImpuestos(d.renglones);
  const conceptos = d.renglones
    .map((r) => {
      const retenciones = [
        r.isrRetenido > 0
          ? `<cfdi:Retencion Base="${d6(r.importe)}" Impuesto="001" TipoFactor="Tasa" TasaOCuota="${d6(r.tasaIsrRetenido)}" Importe="${d6(r.isrRetenido)}"/>`
          : "",
        r.ivaRetenido > 0
          ? `<cfdi:Retencion Base="${d6(r.importe)}" Impuesto="002" TipoFactor="Tasa" TasaOCuota="${d6(r.tasaIvaRetenido)}" Importe="${d6(r.ivaRetenido)}"/>`
          : "",
      ].join("");
      return (
        `<cfdi:Concepto ClaveProdServ="${x(r.claveSat)}"` +
        (r.noIdentificacion ? ` NoIdentificacion="${x(r.noIdentificacion)}"` : "") +
        ` Cantidad="${cantidad(r.cantidad)}" ClaveUnidad="${x(r.unidad)}" ` +
        `Descripcion="${x(r.descripcion)}" ValorUnitario="${d6(r.valorUnitario)}" Importe="${d6(r.importe)}" ObjetoImp="02">` +
        `<cfdi:Impuestos><cfdi:Traslados>${trasladoConcepto(r)}</cfdi:Traslados>` +
        (retenciones ? `<cfdi:Retenciones>${retenciones}</cfdi:Retenciones>` : "") +
        `</cfdi:Impuestos></cfdi:Concepto>`
      );
    })
    .join("");

  const impuestos =
    `<cfdi:Impuestos` +
    (res.totalRetenidos !== null ? ` TotalImpuestosRetenidos="${d2(res.totalRetenidos)}"` : "") +
    (res.totalTrasladados !== null ? ` TotalImpuestosTrasladados="${d2(res.totalTrasladados)}"` : "") +
    `>` +
    (res.retenciones.length
      ? `<cfdi:Retenciones>${res.retenciones.map((r) => `<cfdi:Retencion Impuesto="${r.impuesto}" Importe="${d2(r.importe)}"/>`).join("")}</cfdi:Retenciones>`
      : "") +
    `<cfdi:Traslados>` +
    res.traslados
      .map((g) =>
        g.importe === null
          ? `<cfdi:Traslado Base="${d2(g.base)}" Impuesto="002" TipoFactor="Exento"/>`
          : `<cfdi:Traslado Base="${d2(g.base)}" Impuesto="002" TipoFactor="Tasa" TasaOCuota="${d6(TASA[g.tratamiento])}" Importe="${d2(g.importe)}"/>`,
      )
      .join("") +
    `</cfdi:Traslados></cfdi:Impuestos>`;

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ` +
    `xsi:schemaLocation="http://www.sat.gob.mx/cfd/4 http://www.sat.gob.mx/sitio_internet/cfd/4/cfdv40.xsd" ` +
    `Version="4.0" Serie="${x(d.serie)}" Folio="${d.folio}" Fecha="${fechaCfdi(d.fecha)}" Sello="${t.selloCfd}" ` +
    `FormaPago="${d.formaPago}" NoCertificado="${x(d.noCertificado)}" Certificado="" SubTotal="${d2(d.subtotal)}" ` +
    `Moneda="MXN" Total="${d2(d.total)}" TipoDeComprobante="I" Exportacion="01" MetodoPago="${d.metodoPago}" ` +
    `LugarExpedicion="${x(d.lugarExpedicion)}">` +
    (d.global ? `<cfdi:InformacionGlobal Periodicidad="${d.global.periodicidad}" Meses="${d.global.meses}" Año="${d.global.anio}"/>` : "") +
    (d.relacionados
      ? `<cfdi:CfdiRelacionados TipoRelacion="${d.relacionados.tipoRelacion}">` +
        d.relacionados.uuids.map((u) => `<cfdi:CfdiRelacionado UUID="${x(u)}"/>`).join("") +
        `</cfdi:CfdiRelacionados>`
      : "") +
    `<cfdi:Emisor Rfc="${x(d.emisor.rfc)}" Nombre="${x(d.emisor.nombre)}" RegimenFiscal="${d.emisor.regimen}"/>` +
    `<cfdi:Receptor Rfc="${x(d.receptor.rfc)}" Nombre="${x(d.receptor.nombre)}" DomicilioFiscalReceptor="${x(d.receptor.codigoPostal)}" ` +
    `RegimenFiscalReceptor="${d.receptor.regimen}" UsoCFDI="${d.usoCfdi}"/>` +
    `<cfdi:Conceptos>${conceptos}</cfdi:Conceptos>` +
    impuestos +
    `<cfdi:Complemento><tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" ` +
    `xsi:schemaLocation="http://www.sat.gob.mx/TimbreFiscalDigital http://www.sat.gob.mx/sitio_internet/cfd/TimbreFiscalDigital/TimbreFiscalDigitalv11.xsd" ` +
    `Version="1.1" UUID="${t.uuid}" FechaTimbrado="${t.fechaTimbrado}" RfcProvCertif="${t.rfcProvCertif}" ` +
    `SelloCFD="${t.selloCfd}" NoCertificadoSAT="${t.noCertificadoSat}" SelloSAT="${t.selloSat}"/></cfdi:Complemento>` +
    `</cfdi:Comprobante>\n`
  );
}

// ——— Complemento de pago (CFDI tipo P con Pagos 2.0) ———

/** Impuestos de la factura que se paga, agrupados como en su XML (traslados por tasa, retenciones por impuesto). */
export type ImpuestosDocumento = {
  traslados: { tratamiento: TratamientoIva; base: number; importe: number }[];
  retenciones: { impuesto: "001" | "002"; tasa: number; base: number; importe: number }[];
};

export type DatosPago = {
  serie: string;
  folio: number;
  fecha: Date;
  lugarExpedicion: string;
  noCertificado: string;
  emisor: { rfc: string; nombre: string; regimen: string };
  receptor: { rfc: string; nombre: string; regimen: string; codigoPostal: string };
  fechaPago: Date;
  formaPago: string;
  monto: number;
  documento: {
    uuid: string;
    serie: string;
    folio: number;
    total: number;
    parcialidad: number;
    saldoAnterior: number;
    pagado: number;
    saldoInsoluto: number;
    impuestos: ImpuestosDocumento;
  };
};

const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Impuestos de la factura en proporción a lo que se pagó (lo que pide el complemento por documento). */
export function impuestosDelPago(d: DatosPago["documento"]) {
  const factor = d.pagado / d.total;
  return {
    traslados: d.impuestos.traslados.map((t) => ({
      tratamiento: t.tratamiento,
      base: r6(t.base * factor),
      importe: t.tratamiento === "EXENTO" ? null : r6(t.importe * factor),
    })),
    retenciones: d.impuestos.retenciones.map((r) => ({ impuesto: r.impuesto, tasa: r.tasa, base: r6(r.base * factor), importe: r6(r.importe * factor) })),
  };
}

/** Totales del complemento (nodo Totales), con centavos. */
export function totalesPago(d: DatosPago) {
  const imp = impuestosDelPago(d.documento);
  const suma = (t: TratamientoIva, campo: "base" | "importe") =>
    imp.traslados.filter((x) => x.tratamiento === t).reduce((s, x) => s + (x[campo] ?? 0), 0);
  const hay = (t: TratamientoIva) => imp.traslados.some((x) => x.tratamiento === t);
  const ret = (i: "001" | "002") => imp.retenciones.filter((r) => r.impuesto === i).reduce((s, r) => s + r.importe, 0);
  return {
    retencionesIva: imp.retenciones.some((r) => r.impuesto === "002") ? r2(ret("002")) : null,
    retencionesIsr: imp.retenciones.some((r) => r.impuesto === "001") ? r2(ret("001")) : null,
    iva16: hay("TASA_16") ? { base: r2(suma("TASA_16", "base")), impuesto: r2(suma("TASA_16", "importe")) } : null,
    iva8: hay("TASA_8") ? { base: r2(suma("TASA_8", "base")), impuesto: r2(suma("TASA_8", "importe")) } : null,
    iva0: hay("TASA_0") ? { base: r2(suma("TASA_0", "base")), impuesto: 0 } : null,
    exento: hay("EXENTO") ? r2(suma("EXENTO", "base")) : null,
    montoTotal: r2(d.monto),
  };
}

/** Fecha del pago como la pide el complemento: el día que pagó, a mediodía. */
function fechaPagoCfdi(fecha: Date): string {
  return `${fechaCfdi(fecha).slice(0, 10)}T12:00:00`;
}

export function xmlPago(d: DatosPago, t: Timbre): string {
  const doc = d.documento;
  const imp = impuestosDelPago(doc);
  const tot = totalesPago(d);
  const tasa = (tr: TratamientoIva) => d6(TASA[tr]);
  const retencionesDR = imp.retenciones.length
    ? `<pago20:RetencionesDR>` +
      imp.retenciones
        .map((r) => `<pago20:RetencionDR BaseDR="${d6(r.base)}" ImpuestoDR="${r.impuesto}" TipoFactorDR="Tasa" TasaOCuotaDR="${d6(r.tasa)}" ImporteDR="${d6(r.importe)}"/>`)
        .join("") +
      `</pago20:RetencionesDR>`
    : "";
  const trasladosDR =
    `<pago20:TrasladosDR>` +
    imp.traslados
      .map((x) =>
        x.importe === null
          ? `<pago20:TrasladoDR BaseDR="${d6(x.base)}" ImpuestoDR="002" TipoFactorDR="Exento"/>`
          : `<pago20:TrasladoDR BaseDR="${d6(x.base)}" ImpuestoDR="002" TipoFactorDR="Tasa" TasaOCuotaDR="${tasa(x.tratamiento)}" ImporteDR="${d6(x.importe)}"/>`,
      )
      .join("") +
    `</pago20:TrasladosDR>`;
  const retencionesP = imp.retenciones.length
    ? `<pago20:RetencionesP>` +
      (["001", "002"] as const)
        .filter((i) => imp.retenciones.some((r) => r.impuesto === i))
        .map((i) => `<pago20:RetencionP ImpuestoP="${i}" ImporteP="${d6(imp.retenciones.filter((r) => r.impuesto === i).reduce((s, r) => s + r.importe, 0))}"/>`)
        .join("") +
      `</pago20:RetencionesP>`
    : "";
  const trasladosP =
    `<pago20:TrasladosP>` +
    imp.traslados
      .map((x) =>
        x.importe === null
          ? `<pago20:TrasladoP BaseP="${d6(x.base)}" ImpuestoP="002" TipoFactorP="Exento"/>`
          : `<pago20:TrasladoP BaseP="${d6(x.base)}" ImpuestoP="002" TipoFactorP="Tasa" TasaOCuotaP="${tasa(x.tratamiento)}" ImporteP="${d6(x.importe)}"/>`,
      )
      .join("") +
    `</pago20:TrasladosP>`;
  const totales =
    `<pago20:Totales` +
    (tot.retencionesIva !== null ? ` TotalRetencionesIVA="${d2(tot.retencionesIva)}"` : "") +
    (tot.retencionesIsr !== null ? ` TotalRetencionesISR="${d2(tot.retencionesIsr)}"` : "") +
    (tot.iva16 ? ` TotalTrasladosBaseIVA16="${d2(tot.iva16.base)}" TotalTrasladosImpuestoIVA16="${d2(tot.iva16.impuesto)}"` : "") +
    (tot.iva8 ? ` TotalTrasladosBaseIVA8="${d2(tot.iva8.base)}" TotalTrasladosImpuestoIVA8="${d2(tot.iva8.impuesto)}"` : "") +
    (tot.iva0 ? ` TotalTrasladosBaseIVA0="${d2(tot.iva0.base)}" TotalTrasladosImpuestoIVA0="0.00"` : "") +
    (tot.exento !== null ? ` TotalTrasladosBaseIVAExento="${d2(tot.exento)}"` : "") +
    ` MontoTotalPagos="${d2(tot.montoTotal)}"/>`;

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ` +
    `xmlns:pago20="http://www.sat.gob.mx/Pagos20" ` +
    `xsi:schemaLocation="http://www.sat.gob.mx/cfd/4 http://www.sat.gob.mx/sitio_internet/cfd/4/cfdv40.xsd ` +
    `http://www.sat.gob.mx/Pagos20 http://www.sat.gob.mx/sitio_internet/cfd/Pagos/Pagos20.xsd" ` +
    `Version="4.0" Serie="${x(d.serie)}" Folio="${d.folio}" Fecha="${fechaCfdi(d.fecha)}" Sello="${t.selloCfd}" ` +
    `NoCertificado="${x(d.noCertificado)}" Certificado="" SubTotal="0" Moneda="XXX" Total="0" TipoDeComprobante="P" ` +
    `Exportacion="01" LugarExpedicion="${x(d.lugarExpedicion)}">` +
    `<cfdi:Emisor Rfc="${x(d.emisor.rfc)}" Nombre="${x(d.emisor.nombre)}" RegimenFiscal="${d.emisor.regimen}"/>` +
    `<cfdi:Receptor Rfc="${x(d.receptor.rfc)}" Nombre="${x(d.receptor.nombre)}" DomicilioFiscalReceptor="${x(d.receptor.codigoPostal)}" ` +
    `RegimenFiscalReceptor="${d.receptor.regimen}" UsoCFDI="CP01"/>` +
    `<cfdi:Conceptos><cfdi:Concepto ClaveProdServ="84111506" Cantidad="1" ClaveUnidad="ACT" Descripcion="Pago" ValorUnitario="0" Importe="0" ObjetoImp="01"/></cfdi:Conceptos>` +
    `<cfdi:Complemento><pago20:Pagos Version="2.0">` +
    totales +
    `<pago20:Pago FechaPago="${fechaPagoCfdi(d.fechaPago)}" FormaDePagoP="${d.formaPago}" MonedaP="MXN" TipoCambioP="1" Monto="${d2(d.monto)}">` +
    `<pago20:DoctoRelacionado IdDocumento="${x(doc.uuid)}" Serie="${x(doc.serie)}" Folio="${doc.folio}" MonedaDR="MXN" EquivalenciaDR="1" ` +
    `NumParcialidad="${doc.parcialidad}" ImpSaldoAnt="${d2(doc.saldoAnterior)}" ImpPagado="${d2(doc.pagado)}" ImpSaldoInsoluto="${d2(doc.saldoInsoluto)}" ObjetoImpDR="02">` +
    `<pago20:ImpuestosDR>${retencionesDR}${trasladosDR}</pago20:ImpuestosDR>` +
    `</pago20:DoctoRelacionado>` +
    `<pago20:ImpuestosP>${retencionesP}${trasladosP}</pago20:ImpuestosP>` +
    `</pago20:Pago></pago20:Pagos>` +
    `<tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" ` +
    `xsi:schemaLocation="http://www.sat.gob.mx/TimbreFiscalDigital http://www.sat.gob.mx/sitio_internet/cfd/TimbreFiscalDigital/TimbreFiscalDigitalv11.xsd" ` +
    `Version="1.1" UUID="${t.uuid}" FechaTimbrado="${t.fechaTimbrado}" RfcProvCertif="${t.rfcProvCertif}" ` +
    `SelloCFD="${t.selloCfd}" NoCertificadoSAT="${t.noCertificadoSat}" SelloSAT="${t.selloSat}"/></cfdi:Complemento>` +
    `</cfdi:Comprobante>\n`
  );
}

/** Timbre de prueba del simulador: siempre el mismo para el mismo folio fiscal, y sin validez. */
export function timbreSimulado(uuid: string, fecha: Date): Timbre {
  const sello = (semilla: string) => {
    let s = "";
    for (let i = 0; s.length < 344; i++) s += createHash("sha512").update(`${semilla}:${uuid}:${i}`).digest("base64");
    return s.slice(0, 342) + "==";
  };
  return {
    uuid,
    fechaTimbrado: fechaCfdi(fecha),
    selloCfd: sello("cfd"),
    selloSat: sello("sat"),
    noCertificadoSat: "00000000000000000000",
    rfcProvCertif: "AAA010101AAA", // RFC genérico de pruebas: el simulador no es un proveedor real
  };
}

function atributo(xml: string, elemento: string, nombre: string): string | null {
  const m = xml.match(new RegExp(`<(?:\\w+:)?${elemento}\\b[^>]*?\\s${nombre}="([^"]*)"`));
  return m ? m[1] : null;
}

/** Lee el timbre y los datos de certificación de un XML timbrado (del simulador o de FacturAPI). */
export function leerTimbre(xml: string): Timbre & { noCertificado: string | null } {
  const t = (n: string) => atributo(xml, "TimbreFiscalDigital", n) ?? "";
  return {
    uuid: t("UUID"),
    fechaTimbrado: t("FechaTimbrado"),
    selloCfd: t("SelloCFD"),
    selloSat: t("SelloSAT"),
    noCertificadoSat: t("NoCertificadoSAT"),
    rfcProvCertif: t("RfcProvCertif"),
    noCertificado: atributo(xml, "Comprobante", "NoCertificado"),
  };
}

/** Cadena original del complemento de certificación digital del SAT. */
export function cadenaOriginalTimbre(t: Timbre): string {
  return `||1.1|${t.uuid}|${t.fechaTimbrado}|${t.rfcProvCertif}|${t.selloCfd}|${t.noCertificadoSat}||`;
}

/** Dirección del QR de la representación impresa, para verificar la factura en el portal del SAT. */
export function urlVerificacion(d: { uuid: string; rfcEmisor: string; rfcReceptor: string; total: number; selloCfd: string }) {
  // tt: total sin ceros que no aportan (600 → 600, 493.10 → 493.1)
  const tt = String(Number(d.total.toFixed(6)));
  return (
    `https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=${d.uuid}` +
    `&re=${encodeURIComponent(d.rfcEmisor)}&rr=${encodeURIComponent(d.rfcReceptor)}&tt=${tt}&fe=${encodeURIComponent(d.selloCfd.slice(-8))}`
  );
}
