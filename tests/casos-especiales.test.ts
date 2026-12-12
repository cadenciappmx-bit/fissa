import { describe, expect, it } from "vitest";
import { extractText } from "unpdf";
import { limiteParaCancelar, requiereAceptacion, revisarCancelacion } from "@/lib/fiscal/cancelacion";
import { fechaDePago, hoyLocal, plazoComplemento, revisarPago as revisarNuevoPago, saldoDe } from "@/lib/fiscal/pagos";
import { periodoCerrado, periodoDe, plazoGlobal } from "@/lib/fiscal/periodos";
import { cfdiDePago, cfdiDesdeComprobante, totalesDelCfdi } from "@/lib/facturacion/cfdi";
import {
  comprobanteDeFactura,
  comprobanteDeGlobal,
  comprobanteDePago,
  formaPagoDeGlobal,
  impuestosDeDocumento,
  renglonesDeGlobal,
  ticketDeVenta,
  totalesDeGlobal,
  type FacturaConRenglones,
  type GlobalGuardada,
  type VentaParaGlobal,
} from "@/lib/facturacion/comprobante";
import { pdfFactura, pdfPago } from "@/lib/facturacion/pdf";
import { ErrorTimbrado, revisarComprobante, revisarPago } from "@/lib/facturacion/revision";
import { impuestosDelPago, timbreSimulado, totalesPago, xmlCfdi, xmlPago } from "@/lib/facturacion/xml";

const utc = (s: string) => new Date(s);

describe("periodos de la factura global (hora del centro de México)", () => {
  it("la venta de las 22:00 del 30 de noviembre es de noviembre aunque en UTC ya sea diciembre", () => {
    const p = periodoDe(utc("2026-12-01T04:00:00Z"), "MENSUAL");
    expect(p.meses).toBe("11");
    expect(p.anio).toBe(2026);
    expect(p.inicio.toISOString()).toBe("2026-11-01T06:00:00.000Z");
    expect(p.fin.toISOString()).toBe("2026-12-01T06:00:00.000Z");
    expect(p.nombre).toBe("nov 2026");
  });

  it("diaria", () => {
    const p = periodoDe(utc("2026-12-11T19:00:00Z"), "DIARIA");
    expect([p.inicio.toISOString(), p.fin.toISOString(), p.meses, p.nombre]).toEqual([
      "2026-12-11T06:00:00.000Z",
      "2026-12-12T06:00:00.000Z",
      "12",
      "11 de dic 2026",
    ]);
  });

  it("semanal de lunes a domingo, cortada en el cambio de mes", () => {
    // Jueves 10 de diciembre de 2026: semana del lunes 7 al domingo 13.
    expect(periodoDe(utc("2026-12-10T18:00:00Z"), "SEMANAL").nombre).toBe("7 al 13 de dic 2026");
    // Martes 1 de diciembre: su semana empieza el lunes 30 de noviembre, pero se corta en el día 1.
    const p = periodoDe(utc("2026-12-01T18:00:00Z"), "SEMANAL");
    expect(p.nombre).toBe("1 al 6 de dic 2026");
    expect(p.meses).toBe("12");
    // Y el lunes 30 de noviembre queda solo en su semana de noviembre.
    expect(periodoDe(utc("2026-11-30T18:00:00Z"), "SEMANAL").nombre).toBe("30 de nov 2026");
  });

  it("quincenal", () => {
    expect(periodoDe(utc("2026-02-15T18:00:00Z"), "QUINCENAL").nombre).toBe("1 al 15 de feb 2026");
    expect(periodoDe(utc("2026-02-16T18:00:00Z"), "QUINCENAL").nombre).toBe("16 al 28 de feb 2026");
  });

  it("bimestral usa los meses 13 a 18", () => {
    const p = periodoDe(utc("2026-12-05T18:00:00Z"), "BIMESTRAL");
    expect(p.meses).toBe("18");
    expect(periodoDe(utc("2026-01-05T18:00:00Z"), "BIMESTRAL").meses).toBe("13");
  });

  it("cierre y plazo de 24 horas", () => {
    const p = periodoDe(utc("2026-12-11T19:00:00Z"), "DIARIA");
    expect(periodoCerrado(p, utc("2026-12-12T05:59:59Z"))).toBe(false);
    expect(periodoCerrado(p, utc("2026-12-12T06:00:00Z"))).toBe(true);
    expect(plazoGlobal(p).toISOString()).toBe("2026-12-13T06:00:00.000Z");
  });
});

const renglon = (importe: number, tratamientoIva: "TASA_16" | "TASA_0" | "EXENTO", extra: Record<string, unknown> = {}) =>
  ({
    id: Math.random().toString(36),
    facturaId: "",
    orden: 0,
    conceptoId: null,
    descripcion: "x",
    tipo: "SERVICIO",
    iva: "TASA_16",
    claveSat: "85121703",
    unidad: "E48",
    cantidad: 1,
    precioCapturado: importe,
    precioConIva: false,
    valorUnitario: importe,
    importe,
    tratamientoIva,
    objetoImp: "02",
    ivaImporte: tratamientoIva === "TASA_16" ? Math.round(importe * 0.16 * 1e6) / 1e6 : 0,
    tasaIsrRetenido: 0,
    isrRetenido: 0,
    tasaIvaRetenido: 0,
    ivaRetenido: 0,
    ...extra,
  }) as unknown as VentaParaGlobal["renglones"][number];

const VENTAS: VentaParaGlobal[] = [
  { id: "cmventa0000000000aaaa1111", creado: utc("2026-12-02T18:00:00Z"), formaPago: "01", total: 580, renglones: [renglon(500, "TASA_16")] },
  {
    id: "cmventa0000000000bbbb2222",
    creado: utc("2026-12-03T18:00:00Z"),
    formaPago: "28",
    total: 1300,
    renglones: [renglon(862.068966, "TASA_16"), renglon(200, "TASA_0"), renglon(100, "TASA_0")],
  },
];

const GLOBAL: GlobalGuardada = {
  serie: "A",
  folio: 40,
  timbrada: utc("2026-12-12T07:00:00Z"),
  creado: utc("2026-12-12T07:00:00Z"),
  lugarExpedicion: "06700",
  noCertificado: "30001000000500003416",
  emisorRfc: "CACX7605101P8",
  emisorNombre: "XOCHILT CASAS CHAVEZ",
  emisorRegimen: "612",
  periodicidad: "MENSUAL",
  meses: "12",
  anio: 2026,
};

describe("factura global", () => {
  it("un concepto «Venta» por venta y por tasa, con su número de ticket", () => {
    const r = renglonesDeGlobal(VENTAS);
    expect(r.map((x) => [x.noIdentificacion, x.tratamiento, x.importe])).toEqual([
      ["AAAA1111", "TASA_16", 500],
      ["BBBB2222", "TASA_16", 862.068966],
      ["BBBB2222", "TASA_0", 300],
    ]);
    expect(r.every((x) => x.claveSat === "01010101" && x.unidad === "ACT" && x.descripcion === "Venta" && x.cantidad === 1)).toBe(true);
    expect(ticketDeVenta({ id: "cmventa0000000000aaaa1111" })).toBe("AAAA1111");
  });

  it("totales y forma de pago (la de mayor importe)", () => {
    const t = totalesDeGlobal(renglonesDeGlobal(VENTAS));
    expect(t).toEqual({ subtotal: 1662.07, iva: 217.93, total: 1880 });
    expect(formaPagoDeGlobal(VENTAS)).toBe("28");
  });

  it("al proveedor va a público en general, con información global, y pasa la revisión", () => {
    const cfdi = cfdiDesdeComprobante(comprobanteDeGlobal(GLOBAL, VENTAS));
    expect(cfdi.customer).toMatchObject({ tax_id: "XAXX010101000", legal_name: "PUBLICO EN GENERAL", tax_system: "616", address: { zip: "06700" } });
    expect(cfdi.global).toEqual({ periodicity: "month", months: "12", year: 2026 });
    expect(cfdi.use).toBe("S01");
    expect(cfdi.payment_method).toBe("PUE");
    expect(cfdi.items[0].product.sku).toBe("AAAA1111");
    expect(totalesDelCfdi(cfdi).total).toBe(1880);
    expect(() => revisarComprobante(cfdi)).not.toThrow();
  });

  it("la revisión rechaza una global mal armada o a público en general sin información global", () => {
    const cfdi = cfdiDesdeComprobante(comprobanteDeGlobal(GLOBAL, VENTAS));
    expect(() => revisarComprobante({ ...cfdi, payment_method: "PPD" })).toThrow(ErrorTimbrado);
    expect(() => revisarComprobante({ ...cfdi, use: "G03" })).toThrow(ErrorTimbrado);
    expect(() => revisarComprobante({ ...cfdi, global: undefined })).toThrow(ErrorTimbrado);
  });

  it("ya timbrada, se arma con los conceptos guardados aunque sus ventas cambien", () => {
    const renglones = renglonesDeGlobal(VENTAS);
    const c = comprobanteDeGlobal({ ...GLOBAL, renglones, formaPago: "01" }, []);
    expect(c.renglones).toHaveLength(3);
    expect(c.total).toBe(1880);
    expect(c.formaPago).toBe("01");
  });

  it("XML con InformacionGlobal y NoIdentificacion", () => {
    const c = comprobanteDeGlobal(GLOBAL, VENTAS);
    const xml = xmlCfdi(c, timbreSimulado("6F1C2D3E-0000-4000-8000-000000000001", GLOBAL.timbrada!));
    expect(xml).toContain('<cfdi:InformacionGlobal Periodicidad="04" Meses="12" Año="2026"/>');
    expect(xml).toContain('NoIdentificacion="AAAA1111"');
    expect(xml).toContain('Rfc="XAXX010101000"');
    expect(xml.indexOf("InformacionGlobal")).toBeLessThan(xml.indexOf("cfdi:Emisor"));
  });

  it("PDF de la global: dice que es global y el periodo", async () => {
    const c = comprobanteDeGlobal(GLOBAL, VENTAS);
    const pdf = await pdfFactura(c, timbreSimulado("6F1C2D3E-0000-4000-8000-000000000001", GLOBAL.timbrada!), { simulado: true });
    const { text } = await extractText(pdf, { mergePages: true });
    expect(text).toContain("FACTURA GLOBAL");
    expect(text).toMatch(/mensual, diciembre de\s+2026/);
    expect(text).toContain("#AAAA1111");
  });
});

const FACTURA_PPD = {
  estado: "TIMBRADA" as const,
  serie: "A",
  folio: 12,
  uuid: "11111111-2222-4333-8444-555555555555",
  timbrada: utc("2026-11-20T18:00:00Z"),
  creado: utc("2026-11-20T18:00:00Z"),
  formaPago: "99",
  metodoPago: "PPD" as const,
  usoCfdi: "G03",
  lugarExpedicion: "06700",
  noCertificado: "30001000000500003416",
  emisorRfc: "CACX7605101P8",
  emisorNombre: "XOCHILT CASAS CHAVEZ",
  emisorRegimen: "612",
  receptorRfc: "EKU9003173C9",
  receptorNombre: "ESCUELA KEMPER URGATE",
  receptorRegimen: "601",
  receptorCp: "42501",
  subtotal: 425.09,
  total: 493.11,
  renglones: [renglon(425.086207, "TASA_16", { isrRetenido: 42.508621, tasaIsrRetenido: 0.1, ivaRetenido: 45.342529, tasaIvaRetenido: 0.106667 })],
} as unknown as FacturaConRenglones;

describe("pagos y complemento", () => {
  it("saldo sin contar pagos cancelados", () => {
    const s = saldoDe(493.11, [
      { monto: 200, cancelado: null },
      { monto: 100, cancelado: utc("2026-12-01T00:00:00Z") },
    ]);
    expect(s).toEqual({ total: 493.11, pagado: 200, saldo: 293.11, parcialidad: 2 });
  });

  it("plazo del complemento: día 5 del mes siguiente", () => {
    expect(plazoComplemento(utc("2026-12-31T18:00:00Z")).toISOString()).toBe("2027-01-06T06:00:00.000Z");
    expect(plazoComplemento(utc("2026-12-01T03:00:00Z")).toISOString()).toBe("2026-12-06T06:00:00.000Z"); // 30 de nov local
  });

  it("fecha del formulario al mediodía del centro", () => {
    expect(fechaDePago("2026-12-11")?.toISOString()).toBe("2026-12-11T18:00:00.000Z");
    expect(fechaDePago("2026-02-30")).toBeNull();
    expect(fechaDePago("11/12/2026")).toBeNull();
    expect(hoyLocal(utc("2026-12-12T05:00:00Z"))).toBe("2026-12-11");
  });

  it("revisa monto y fecha del pago", () => {
    const base = { saldo: 293.11, timbrada: FACTURA_PPD.timbrada!, ahora: utc("2026-12-11T20:00:00Z"), fecha: utc("2026-12-11T18:00:00Z") };
    expect(revisarNuevoPago({ ...base, monto: 100 })).toBeNull();
    expect(revisarNuevoPago({ ...base, monto: 293.11 })).toBeNull();
    expect(revisarNuevoPago({ ...base, monto: 300 })).toMatch(/más de lo que falta/);
    expect(revisarNuevoPago({ ...base, monto: 0 })).toMatch(/cuánto/);
    expect(revisarNuevoPago({ ...base, monto: 10.005 })).toMatch(/dos decimales/);
    expect(revisarNuevoPago({ ...base, monto: 10, fecha: utc("2026-12-13T18:00:00Z") })).toMatch(/futuro/);
    expect(revisarNuevoPago({ ...base, monto: 10, fecha: utc("2026-11-19T18:00:00Z") })).toMatch(/antes de la factura/);
  });

  it("impuestos de la factura agrupados para repartirlos", () => {
    const factura = comprobanteDeFactura(FACTURA_PPD);
    const imp = impuestosDeDocumento(factura.renglones);
    expect(imp.traslados).toEqual([{ tratamiento: "TASA_16", base: 425.086207, importe: 68.013793 }]);
    expect(imp.retenciones.map((r) => r.impuesto)).toEqual(["001", "002"]);
  });

  const pago = {
    serie: "A",
    folio: 13,
    timbrado: utc("2026-12-11T20:00:00Z"),
    creado: utc("2026-12-11T20:00:00Z"),
    lugarExpedicion: "06700",
    noCertificado: "30001000000500003416",
    fecha: utc("2026-12-11T18:00:00Z"),
    formaPago: "03",
    monto: 200,
    parcialidad: 1,
    saldoAnterior: 493.11,
    saldoInsoluto: 293.11,
  };

  it("complemento: impuestos en proporción a lo pagado y totales", () => {
    const d = comprobanteDePago(pago, FACTURA_PPD);
    const imp = impuestosDelPago(d.documento);
    expect(imp.traslados[0].base).toBeCloseTo(172.410297, 5);
    const t = totalesPago(d);
    expect(t).toMatchObject({ montoTotal: 200, iva16: { base: 172.41, impuesto: 27.59 }, retencionesIsr: 17.24, retencionesIva: 18.39 });
  });

  it("al proveedor y la revisión", () => {
    const c = cfdiDePago(comprobanteDePago(pago, FACTURA_PPD));
    expect(c.type).toBe("P");
    const doc = c.complements[0].data[0];
    expect(doc.payment_form).toBe("03");
    expect(doc.date).toBe("2026-12-11");
    expect(doc.related_documents[0]).toMatchObject({ uuid: FACTURA_PPD.uuid, amount: 200, installment: 1, last_balance: 493.11 });
    expect(() => revisarPago(c)).not.toThrow();
    const malo = structuredClone(c);
    malo.complements[0].data[0].related_documents[0].amount = 600;
    expect(() => revisarPago(malo)).toThrow(ErrorTimbrado);
    const sinForma = structuredClone(c);
    sinForma.complements[0].data[0].payment_form = "99";
    expect(() => revisarPago(sinForma)).toThrow(ErrorTimbrado);
  });

  it("XML del pago (Pagos 2.0) y su PDF", async () => {
    const d = comprobanteDePago(pago, FACTURA_PPD);
    const t = timbreSimulado("99999999-2222-4333-8444-555555555555", pago.timbrado);
    const xml = xmlPago(d, t);
    expect(xml).toContain('TipoDeComprobante="P"');
    expect(xml).toContain('Version="2.0"');
    expect(xml).toContain('ImpSaldoInsoluto="293.11"');
    expect(xml).toContain('FechaPago="2026-12-11T12:00:00"');
    const pdf = await pdfPago(d, t, { simulado: false });
    const { text } = await extractText(pdf, { mergePages: true });
    expect(text).toContain("COMPLEMENTO DE PAGO");
    expect(text).toContain("PAGO RECIBIDO");
    expect(text).toContain("A-12");
    expect(text).toMatch(/293\.11/);
  });
});

describe("cancelación", () => {
  it("plazo: hasta abril del año siguiente al que se emitió", () => {
    expect(limiteParaCancelar(utc("2026-03-10T18:00:00Z")).toISOString()).toBe("2027-05-01T06:00:00.000Z");
    // 31 de diciembre a las 23:00 en el centro ya es 2027 en UTC, pero se emitió en 2026.
    expect(limiteParaCancelar(utc("2027-01-01T05:00:00Z")).toISOString()).toBe("2027-05-01T06:00:00.000Z");
  });

  it("aceptación del receptor: más de $1,000, no público en general, después del día siguiente", () => {
    const timbrada = utc("2026-12-01T18:00:00Z");
    const despues = utc("2026-12-10T18:00:00Z");
    expect(requiereAceptacion({ total: 1500, receptorRfc: "MISC491214B86", timbrada, ahora: despues })).toBe(true);
    expect(requiereAceptacion({ total: 1000, receptorRfc: "MISC491214B86", timbrada, ahora: despues })).toBe(false);
    expect(requiereAceptacion({ total: 1500, receptorRfc: "XAXX010101000", timbrada, ahora: despues })).toBe(false);
    expect(requiereAceptacion({ total: 1500, receptorRfc: "MISC491214B86", timbrada, ahora: utc("2026-12-02T23:00:00Z") })).toBe(false);
  });

  it("qué impide cancelar", () => {
    const base = { estado: "TIMBRADA", timbrada: utc("2026-12-01T18:00:00Z"), cancelacionSolicitada: null, metodoPago: "PUE", pagosActivos: 0 };
    const ahora = utc("2026-12-11T18:00:00Z");
    expect(revisarCancelacion(base, ahora)).toEqual({ ok: true });
    expect(revisarCancelacion({ ...base, pagosActivos: 1 }, ahora)).toMatchObject({ ok: false, razon: expect.stringMatching(/pagos/) });
    expect(revisarCancelacion({ ...base, cancelacionSolicitada: ahora }, ahora)).toMatchObject({ ok: false });
    expect(revisarCancelacion({ ...base, estado: "CANCELADA" }, ahora)).toMatchObject({ ok: false });
    expect(revisarCancelacion(base, utc("2027-05-02T18:00:00Z"))).toMatchObject({ ok: false, razon: expect.stringMatching(/plazo/) });
  });

  it("la sustituta lleva la relación 04 con la original y su PDF la menciona", async () => {
    const original = "11111111-2222-4333-8444-555555555555";
    const c = comprobanteDeFactura({ ...FACTURA_PPD, uuid: "AAAAAAAA-2222-4333-8444-555555555555" }, null, original);
    const xml = xmlCfdi(c, timbreSimulado("AAAAAAAA-2222-4333-8444-555555555555", FACTURA_PPD.timbrada!));
    expect(xml).toContain(`<cfdi:CfdiRelacionados TipoRelacion="04"><cfdi:CfdiRelacionado UUID="${original}"/></cfdi:CfdiRelacionados>`);
    const pdf = await pdfFactura(c, timbreSimulado("AAAAAAAA-2222-4333-8444-555555555555", FACTURA_PPD.timbrada!), { simulado: false, cancelada: true });
    const { text } = await extractText(pdf, { mergePages: true });
    expect(text).toContain(`Sustituye a: ${original}`);
    expect(text).toContain("CANCELADA");
  });
});
