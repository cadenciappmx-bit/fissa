// Facturas de compra ficticias (CFDI 4.0 de ingreso) para las pruebas.
export type LineaFicticia = { desc: string; clave: string; unidad: string; sku?: string; cantidad?: number; valor?: number };

export function xmlCompra(o: {
  uuid?: string;
  emisor?: string;
  receptor?: string;
  prefijo?: string; // cfdi por omisión; "" para espacio por omisión
  lineas: LineaFicticia[];
  sello?: string;
  selloTimbre?: string;
  tipo?: string;
  version?: string;
  // Para Mis gastos (si no se dan, el XML queda como antes: sin forma ni método de pago y con uso G01)
  fecha?: string;
  formaPago?: string;
  metodoPago?: string;
  usoCfdi?: string;
  emisorNombre?: string;
  subtotal?: number; // el IVA es el 16 % de este subtotal
}): string {
  const p = o.prefijo ?? "cfdi";
  const q = p ? `${p}:` : "";
  const ns = p ? `xmlns:${p}="http://www.sat.gob.mx/cfd/4"` : `xmlns="http://www.sat.gob.mx/cfd/4"`;
  const sello = o.sello ?? "U0VMTE9GSUNUSUNJTw==";
  const sub = o.subtotal ?? 200;
  const iva = Math.round(sub * 16) / 100;
  const pago = `${o.formaPago ? ` FormaPago="${o.formaPago}"` : ""}${o.metodoPago ? ` MetodoPago="${o.metodoPago}"` : ""}`;
  const conceptos = o.lineas
    .map(
      (l) =>
        `<${q}Concepto ClaveProdServ="${l.clave}"${l.sku ? ` NoIdentificacion="${l.sku}"` : ""} Cantidad="${l.cantidad ?? 1}" ClaveUnidad="${l.unidad}" Descripcion="${l.desc}" ValorUnitario="${l.valor ?? 50}" Importe="${(l.valor ?? 50) * (l.cantidad ?? 1)}" ObjetoImp="02"/>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<${q}Comprobante ${ns} xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="${o.version ?? "4.0"}" Fecha="${o.fecha ?? "2026-12-10T10:00:00"}" Sello="${sello}"${pago} SubTotal="${sub}" Moneda="MXN" Total="${sub + iva}" TipoDeComprobante="${o.tipo ?? "I"}" Exportacion="01" LugarExpedicion="22000">
  <${q}Emisor Rfc="${o.emisor ?? "EKU9003173C9"}" Nombre="${o.emisorNombre ?? "DISTRIBUIDORA MEDICA FICTICIA"}" RegimenFiscal="601"/>
  <${q}Receptor Rfc="${o.receptor ?? "CACX7605101P8"}" Nombre="JUANA PEREZ GOMEZ" DomicilioFiscalReceptor="22000" RegimenFiscalReceptor="612" UsoCFDI="${o.usoCfdi ?? "G01"}"/>
  <${q}Conceptos>${conceptos}</${q}Conceptos>
  <${q}Impuestos TotalImpuestosTrasladados="${iva}"><${q}Traslados><${q}Traslado Base="${sub}" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="${iva}"/></${q}Traslados></${q}Impuestos>
  <${q}Complemento><tfd:TimbreFiscalDigital Version="1.1" UUID="${o.uuid ?? "5A1B2C3D-0000-4000-8000-00000000A001"}" FechaTimbrado="2026-12-10T10:01:00" SelloCFD="${o.selloTimbre ?? sello}" NoCertificadoSAT="00001000000500000000" SelloSAT="U0FU"/></${q}Complemento>
</${q}Comprobante>`;
}
