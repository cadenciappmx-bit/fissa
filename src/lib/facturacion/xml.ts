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
};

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
        `<cfdi:Concepto ClaveProdServ="${x(r.claveSat)}" Cantidad="${cantidad(r.cantidad)}" ClaveUnidad="${x(r.unidad)}" ` +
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
