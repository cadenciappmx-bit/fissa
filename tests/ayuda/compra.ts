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
}): string {
  const p = o.prefijo ?? "cfdi";
  const q = p ? `${p}:` : "";
  const ns = p ? `xmlns:${p}="http://www.sat.gob.mx/cfd/4"` : `xmlns="http://www.sat.gob.mx/cfd/4"`;
  const sello = o.sello ?? "U0VMTE9GSUNUSUNJTw==";
  const conceptos = o.lineas
    .map(
      (l) =>
        `<${q}Concepto ClaveProdServ="${l.clave}"${l.sku ? ` NoIdentificacion="${l.sku}"` : ""} Cantidad="${l.cantidad ?? 1}" ClaveUnidad="${l.unidad}" Descripcion="${l.desc}" ValorUnitario="${l.valor ?? 50}" Importe="${(l.valor ?? 50) * (l.cantidad ?? 1)}" ObjetoImp="02"/>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<${q}Comprobante ${ns} xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="${o.version ?? "4.0"}" Fecha="2026-12-10T10:00:00" Sello="${sello}" SubTotal="200" Moneda="MXN" Total="232" TipoDeComprobante="${o.tipo ?? "I"}" Exportacion="01" LugarExpedicion="22000">
  <${q}Emisor Rfc="${o.emisor ?? "EKU9003173C9"}" Nombre="DISTRIBUIDORA MEDICA FICTICIA" RegimenFiscal="601"/>
  <${q}Receptor Rfc="${o.receptor ?? "CACX7605101P8"}" Nombre="JUANA PEREZ GOMEZ" DomicilioFiscalReceptor="22000" RegimenFiscalReceptor="612" UsoCFDI="G01"/>
  <${q}Conceptos>${conceptos}</${q}Conceptos>
  <${q}Impuestos TotalImpuestosTrasladados="32"><${q}Traslados><${q}Traslado Base="200" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="32"/></${q}Traslados></${q}Impuestos>
  <${q}Complemento><tfd:TimbreFiscalDigital Version="1.1" UUID="${o.uuid ?? "5A1B2C3D-0000-4000-8000-00000000A001"}" FechaTimbrado="2026-12-10T10:01:00" SelloCFD="${o.selloTimbre ?? sello}" NoCertificadoSAT="00001000000500000000" SelloSAT="U0FU"/></${q}Complemento>
</${q}Comprobante>`;
}
