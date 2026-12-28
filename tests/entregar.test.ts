import { readFileSync } from "node:fs";
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { extractText } from "unpdf";
import catalogos from "../data/sat/catalogos.json";
import { importeConLetra } from "@/lib/dinero";
import { calcularFactura, type EntradaMotor, type RenglonEntrada, type ResultadoMotor } from "@/lib/fiscal/motor";
import { pdfFactura } from "@/lib/facturacion/pdf";
import { cadenaOriginalTimbre, fechaCfdi, leerTimbre, timbreSimulado, urlVerificacion, xmlCfdi, type DatosComprobante } from "@/lib/facturacion/xml";

const SERVICIO: RenglonEntrada = {
  descripcion: "Consulta podológica",
  tipo: "SERVICIO",
  iva: "TASA_16",
  claveSat: "85121703",
  unidad: "E48",
  claveConEstimulo: true,
  cantidad: 1,
  precio: 600,
  precioConIva: true,
};
const PACIENTE = { rfc: "MISC491214B86", nombre: "CECILIA MIRANDA SANCHEZ", regimen: "605", codigoPostal: "06300", persona: "FISICA" as const };
const EMPRESA = { rfc: "EKU9003173C9", nombre: "ESCUELA KEMPER URGATE", regimen: "601", codigoPostal: "42501", persona: "MORAL" as const };
const FECHA = new Date("2026-12-11T19:45:30Z"); // 13:45:30 en la Ciudad de México

function entrada(cambios: Partial<EntradaMotor> = {}): EntradaMotor {
  return {
    emisor: { regimen: "612", cedula: "12345678", sellosVencen: new Date("2030-01-01") },
    consultorio: { zona: "GENERAL", avisoFronterizo: false, codigoPostal: "06700" },
    receptor: PACIENTE,
    renglones: [SERVICIO],
    pago: { forma: "28", pendiente: false },
    usoCfdi: "D01",
    usos: catalogos.usosCfdi,
    ahora: FECHA,
    ...cambios,
  };
}

function comprobante(r: ResultadoMotor): DatosComprobante {
  return {
    serie: "A",
    folio: 7,
    fecha: FECHA,
    lugarExpedicion: "06700",
    formaPago: r.formaPago,
    metodoPago: r.metodoPago,
    usoCfdi: r.usoCfdi,
    noCertificado: "30001000000500003416",
    emisor: { rfc: "CACX7605101P8", nombre: "XOCHILT CASAS CHAVEZ", regimen: "612" },
    receptor: r.receptor,
    renglones: r.renglones.map((x) => ({
      claveSat: x.claveSat!,
      cantidad: x.cantidad,
      unidad: x.unidad,
      descripcion: x.descripcion,
      valorUnitario: x.valorUnitario,
      importe: x.importe,
      tratamiento: x.tratamiento!,
      ivaImporte: x.ivaImporte,
      tasaIsrRetenido: x.tasaIsrRetenido,
      isrRetenido: x.isrRetenido,
      tasaIvaRetenido: x.tasaIvaRetenido,
      ivaRetenido: x.ivaRetenido,
    })),
    subtotal: r.subtotal,
    total: r.total,
  };
}

const UUID = "B78A2333-049E-4A21-812D-A3D0D05AC074";
const xmlDe = (r: ResultadoMotor) => xmlCfdi(comprobante(r), timbreSimulado(UUID, FECHA));
const num = (xml: string, atributo: string) => Number(xml.match(new RegExp(`<cfdi:(?:Comprobante|Impuestos)\\b[^>]*\\s${atributo}="([^"]+)"`))?.[1] ?? 0);

describe("importe con letra", () => {
  it.each([
    [600, "SEISCIENTOS PESOS 00/100 M.N."],
    [1, "UN PESO 00/100 M.N."],
    [21, "VEINTIUN PESOS 00/100 M.N."],
    [101, "CIENTO UN PESOS 00/100 M.N."],
    [100, "CIEN PESOS 00/100 M.N."],
    [493.11, "CUATROCIENTOS NOVENTA Y TRES PESOS 11/100 M.N."],
    [1500.5, "MIL QUINIENTOS PESOS 50/100 M.N."],
    [21000, "VEINTIUN MIL PESOS 00/100 M.N."],
    [1_000_000, "UN MILLÓN DE PESOS 00/100 M.N."],
    [2_500_000.99, "DOS MILLONES QUINIENTOS MIL PESOS 99/100 M.N."],
  ])("%s", (n, texto) => expect(importeConLetra(n)).toBe(texto));
});

describe("XML del CFDI 4.0", () => {
  it("fecha en hora de la Ciudad de México, sin zona", () => {
    expect(fechaCfdi(FECHA)).toBe("2026-12-11T13:45:30");
  });

  it("consulta al 16%", () => {
    const xml = xmlDe(calcularFactura(entrada()));
    expect(xml).toContain('Version="4.0" Serie="A" Folio="7" Fecha="2026-12-11T13:45:30"');
    expect(xml).toContain('SubTotal="517.24" Moneda="MXN" Total="600.00" TipoDeComprobante="I" Exportacion="01" MetodoPago="PUE"');
    expect(xml).toContain('<cfdi:Traslado Base="517.241379" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="82.758621"/>');
    expect(xml).toContain('<cfdi:Impuestos TotalImpuestosTrasladados="82.76">');
    expect(xml).toContain(`UUID="${UUID}"`);
  });

  it("exento y tasa 0% son distintos", () => {
    const r = calcularFactura(
      entrada({
        emisor: { regimen: "612", cedula: "12345678", sellosVencen: new Date("2030-01-01") },
        renglones: [
          { ...SERVICIO, descripcion: "Consulta médica", iva: "EXENTO", claveSat: "85121501", precio: 800 },
          { ...SERVICIO, descripcion: "Medicina", tipo: "PRODUCTO", iva: "TASA_0", claveSat: "51101805", unidad: "XBX", precio: 200 },
        ],
      }),
    );
    const xml = xmlDe(r);
    expect(xml).toContain('<cfdi:Traslado Base="800.000000" Impuesto="002" TipoFactor="Exento"/>');
    expect(xml).toContain('<cfdi:Traslado Base="200.000000" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.000000" Importe="0.000000"/>');
    expect(xml).toContain('<cfdi:Traslado Base="200.00" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.000000" Importe="0.00"/>');
    expect(xml).toContain('<cfdi:Traslado Base="800.00" Impuesto="002" TipoFactor="Exento"/>');
    expect(xml).toContain('TotalImpuestosTrasladados="0.00"');
  });

  it("solo exento: sin total de impuestos trasladados", () => {
    const r = calcularFactura(
      entrada({
        emisor: { regimen: "612", cedula: "12345678", sellosVencen: new Date("2030-01-01") },
        renglones: [{ ...SERVICIO, iva: "EXENTO", claveSat: "85121501", precio: 800 }],
      }),
    );
    expect(xmlDe(r)).toContain("<cfdi:Impuestos><cfdi:Traslados>");
  });

  it("retenciones a una empresa: una por impuesto", () => {
    const xml = xmlDe(calcularFactura(entrada({ receptor: EMPRESA, usoCfdi: "G03", pago: { forma: "03", pendiente: false } })));
    expect(xml).toContain('<cfdi:Retencion Base="517.241379" Impuesto="001" TipoFactor="Tasa" TasaOCuota="0.100000" Importe="51.724138"/>');
    expect(xml).toContain('<cfdi:Retencion Base="517.241379" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.106667" Importe="55.172586"/>');
    expect(xml).toContain('<cfdi:Impuestos TotalImpuestosRetenidos="106.89" TotalImpuestosTrasladados="82.76"><cfdi:Retenciones><cfdi:Retencion Impuesto="001" Importe="51.72"/><cfdi:Retencion Impuesto="002" Importe="55.17"/>');
    expect(xml).toContain('Total="493.11"');
  });

  it("pago pendiente: PPD y forma 99", () => {
    const xml = xmlDe(calcularFactura(entrada({ pago: { forma: null, pendiente: true } })));
    expect(xml).toContain('FormaPago="99"');
    expect(xml).toContain('MetodoPago="PPD"');
  });

  it("escapa los caracteres especiales", () => {
    const r = calcularFactura(entrada({ renglones: [{ ...SERVICIO, descripcion: 'Plantillas "a la medida" <talla 25> & más' }] }));
    const xml = xmlCfdi({ ...comprobante(r), receptor: { ...PACIENTE, nombre: "PEREZ & HIJOS" } }, timbreSimulado(UUID, FECHA));
    expect(xml).toContain('Descripcion="Plantillas &quot;a la medida&quot; &lt;talla 25&gt; &amp; más"');
    expect(xml).toContain('Nombre="PEREZ &amp; HIJOS"');
  });

  it("subtotal + trasladados − retenidos = total, en todos los casos", () => {
    const fallas: string[] = [];
    for (const receptor of [PACIENTE, EMPRESA])
      for (let precio = 1; precio <= 3000; precio += 11) {
        const r = calcularFactura(
          entrada({
            receptor,
            usoCfdi: receptor === EMPRESA ? "G03" : "D01",
            renglones: [SERVICIO, { ...SERVICIO, tipo: "PRODUCTO" as const, claveSat: "46182208", unidad: "PR", cantidad: 2 }].map((x, i) => ({ ...x, precio: precio + i * 7.77 })),
          }),
        );
        const xml = xmlDe(r);
        const calculado = Math.round((num(xml, "SubTotal") + num(xml, "TotalImpuestosTrasladados") - num(xml, "TotalImpuestosRetenidos")) * 100) / 100;
        if (calculado !== num(xml, "Total")) fallas.push(`${receptor.rfc} $${precio}: ${calculado} ≠ ${num(xml, "Total")}`);
      }
    expect(fallas.slice(0, 5)).toEqual([]);
  });

  it("lee el timbre de vuelta y arma la cadena original y el QR", () => {
    const timbre = timbreSimulado(UUID, FECHA);
    const leido = leerTimbre(xmlDe(calcularFactura(entrada())));
    expect(leido).toMatchObject({ ...timbre, noCertificado: "30001000000500003416" });
    expect(timbre.selloCfd).toHaveLength(344);
    expect(timbreSimulado(UUID, FECHA).selloCfd).toBe(timbre.selloCfd); // siempre el mismo
    expect(cadenaOriginalTimbre(timbre)).toMatch(/^\|\|1\.1\|B78A2333-.+\|00000000000000000000\|\|$/);
    expect(urlVerificacion({ uuid: UUID, rfcEmisor: "CACX7605101P8", rfcReceptor: "MISC491214B86", total: 600, selloCfd: timbre.selloCfd })).toBe(
      `https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=${UUID}&re=CACX7605101P8&rr=MISC491214B86&tt=600&fe=${encodeURIComponent(timbre.selloCfd.slice(-8))}`,
    );
  });
});

describe("PDF de la factura", () => {
  it("lleva los datos fiscales, el pie de fissa y la marca de prueba", async () => {
    const r = calcularFactura(entrada({ receptor: EMPRESA, usoCfdi: "G03", pago: { forma: "03", pendiente: false } }));
    const pdf = await pdfFactura(comprobante(r), timbreSimulado(UUID, FECHA), { simulado: true });
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
    const { text } = await extractText(pdf, { mergePages: true });
    for (const t of ["XOCHILT CASAS CHAVEZ", "A-7", UUID, "ESCUELA KEMPER URGATE", "Retención de ISR", "$493.11", "CUATROCIENTOS NOVENTA Y TRES PESOS 11/100 M.N.", "Factura hecha con", "PRUEBA", "representación impresa de un CFDI"])
      expect(text).toContain(t);
  });

  it("sin la marca de prueba cuando es real, y con muchos renglones usa varias páginas", async () => {
    const r = calcularFactura(entrada({ renglones: Array.from({ length: 40 }, (_, i) => ({ ...SERVICIO, descripcion: `Consulta ${i + 1} con una descripción larga que ocupa más de un renglón en la factura impresa`, precio: 100 + i })) }));
    const pdf = await pdfFactura(comprobante(r), timbreSimulado(UUID, FECHA), { simulado: false });
    const { text, totalPages } = await extractText(pdf, { mergePages: true });
    expect(text).not.toContain("PRUEBA");
    expect(totalPages).toBeGreaterThan(1);
    expect(text).toContain("Consulta 40");
  });

  it("con el logo del profesional arriba, sin tapar su nombre", async () => {
    const imagenes = async (pdf: Uint8Array) => {
      const doc = await PDFDocument.load(pdf);
      return doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && o.dict.get(PDFName.of("Subtype")) === PDFName.of("Image")).length;
    };
    const r = calcularFactura(entrada({}));
    const sin = await pdfFactura(comprobante(r), timbreSimulado(UUID, FECHA), { simulado: true });
    for (const [archivo, tipo] of [["logo.png", "image/png"], ["logo.jpg", "image/jpeg"]] as const) {
      const datos = new Uint8Array(readFileSync(`tests/fixtures/logos/${archivo}`));
      const con = await pdfFactura(comprobante(r), timbreSimulado(UUID, FECHA), { simulado: true, logo: { datos, tipo } });
      expect(await imagenes(con)).toBeGreaterThan(await imagenes(sin));
      expect((await extractText(con, { mergePages: true })).text).toContain("XOCHILT CASAS CHAVEZ");
    }
  });

  it("no falla con caracteres que la fuente no tiene", async () => {
    const r = calcularFactura(entrada({ renglones: [{ ...SERVICIO, descripcion: "Consulta 😊 ≈ 1 hora" }] }));
    const pdf = await pdfFactura(comprobante(r), timbreSimulado(UUID, FECHA), { simulado: true });
    expect(pdf.length).toBeGreaterThan(1000);
  });
});
