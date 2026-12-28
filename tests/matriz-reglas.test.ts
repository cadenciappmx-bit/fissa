// Bloque 10: un caso por cada regla de la hoja «Reglas», con la factura completa cuando la regla la toca.
import { describe, expect, it } from "vitest";
import { comprobanteDeGlobal, type GlobalGuardada, type VentaParaGlobal } from "@/lib/facturacion/comprobante";
import { cfdiDesdeComprobante } from "@/lib/facturacion/cfdi";
import { revisarComprobante } from "@/lib/facturacion/revision";
import { timbreSimulado, xmlCfdi } from "@/lib/facturacion/xml";
import { limiteParaCancelar, requiereAceptacion, revisarCancelacion } from "@/lib/fiscal/cancelacion";
import { COBERTURA } from "@/lib/fiscal/cobertura";
import { calcularFactura, type RenglonEntrada } from "@/lib/fiscal/motor";
import { plazoComplemento } from "@/lib/fiscal/pagos";
import { validarRfc } from "@/lib/sat/rfc";
import { archivo } from "./ayuda/catalogo";
import { EMPRESA, entradaMotor, FECHA, hayXmllint, PACIENTE, renglonDe, validarXml, xmlDe } from "./casos/armar";
import { CASOS_CONCEPTOS, type CasoConcepto } from "./casos/conceptos";
import { CASOS_REGLAS } from "./casos/reglas";

const caso = (id: string) => CASOS_CONCEPTOS.find((c) => c.conceptoId === id)!;
const renglon = (id: string, precio = 580, cambios: Partial<CasoConcepto> = {}) => renglonDe({ ...caso(id), ...cambios }, precio);
const calc = (renglones: RenglonEntrada[], cambios: Parameters<typeof entradaMotor>[1] = {}) => calcularFactura(entradaMotor(renglones, cambios));
type R = ReturnType<typeof calc>;
const avisos = (r: R, regla: string) => r.avisos.filter((a) => a.regla === regla);
const bloqueos = (r: R) => r.avisos.filter((a) => a.nivel === "bloqueo");
const utc = (s: string) => new Date(s);

describe("matriz de reglas: cobertura de la hoja «Reglas»", () => {
  it("hay un caso por cada regla de la hoja, y cada una está en la tabla de cobertura", () => {
    const hoja = archivo.datos.Reglas.map((r) => r.regla_id).sort();
    expect(CASOS_REGLAS.map((c) => c.regla).sort()).toEqual(hoja);
    for (const id of hoja) expect(COBERTURA[id], id).toBeDefined();
  });
});

describe("matriz de reglas", () => {
  it("R002 uso de la factura y cédula para deducir", () => {
    const bien = calc([renglon("C017")]);
    expect(bien).toMatchObject({ usoCfdi: "D01", puedeTimbrar: true });
    const empresa = calc([renglon("C017")], { receptor: EMPRESA, usoCfdi: "D01" });
    expect(bloqueos(empresa).map((a) => a.regla)).toContain("R002");
    const sinCedula = calc([renglon("C011")], { emisor: { regimen: "612", cedula: null, sellosVencen: new Date("2030-01-01") } });
    expect(avisos(sinCedula, "R002")[0]?.texto).toMatch(/cédula/);
    expect(sinCedula.puedeTimbrar).toBe(true); // es aviso de deducibilidad, no impide facturar
  });

  it("R003 efectivo", () => {
    const r = calc([renglon("C011")], { pago: { forma: "01", pendiente: false } });
    expect(r).toMatchObject({ metodoPago: "PUE", formaPago: "01", puedeTimbrar: true });
    expect(avisos(r, "R003")[0]).toMatchObject({ nivel: "aviso", categoria: "deducibilidad" });
  });

  it("R004 forma real o pago pendiente", () => {
    expect(calc([renglon("C011")])).toMatchObject({ metodoPago: "PUE", formaPago: "28" });
    const pendiente = calc([renglon("C011")], { pago: { forma: null, pendiente: true } });
    expect(pendiente).toMatchObject({ metodoPago: "PPD", formaPago: "99", puedeTimbrar: true });
    expect(avisos(pendiente, "R004")[0]?.texto).toMatch(/complemento de pago/);
    expect(plazoComplemento(utc("2026-12-20T18:00:00Z")).toISOString()).toBe("2027-01-06T06:00:00.000Z"); // hasta el 5 de enero, hora del centro
    const xml = xmlDe(pendiente, 401);
    expect(xml).toContain('MetodoPago="PPD"');
    expect(xml).toContain('FormaPago="99"');
  });

  it("R005 paciente en RESICO", () => {
    const resico = { ...PACIENTE, regimen: "626" };
    const d01 = calc([renglon("C011")], { receptor: resico, usoCfdi: "D01" });
    expect(bloqueos(d01).map((a) => a.regla)).toContain("R005");
    const g03 = calc([renglon("C011")], { receptor: resico, usoCfdi: "G03" });
    expect(g03.puedeTimbrar).toBe(true);
    expect(avisos(g03, "R005")).toHaveLength(1);
  });

  it("R006 empresa como cliente en actividades profesionales", () => {
    const r = calc([renglon("C017")], { receptor: EMPRESA, usoCfdi: "G03" });
    expect(r).toMatchObject({ subtotal: 500, iva: 80, isrRetenido: 50, ivaRetenido: 53.33, total: 476.67, puedeTimbrar: true });
    expect(avisos(r, "R006")).toHaveLength(1);
    const xml = xmlDe(r, 601);
    expect(xml).toContain('TotalImpuestosRetenidos="103.33"');
    if (hayXmllint) expect(validarXml({ R006: xml })).toEqual({});
  });

  it("R007 empresa como cliente y profesional en RESICO", () => {
    const r = calc([renglon("C011")], { emisor: { regimen: "626", cedula: "12345678", sellosVencen: new Date("2030-01-01") }, receptor: EMPRESA, usoCfdi: "G03" });
    expect(r.isrRetenido).toBe(6.25);
    expect(r.renglones[0].tasaIsrRetenido).toBe(0.0125);
    expect(avisos(r, "R007")).toHaveLength(1);
  });

  it("R008 factura mixta: servicio y producto, cada uno con lo suyo", () => {
    const r = calc([renglon("C011", 580), renglon("C016", 50)]);
    expect(r.renglones.map((x) => [x.claveSat, x.unidad, x.tratamiento])).toEqual([
      ["85151600", "E48", "TASA_16"],
      ["50307025", "KGM", "TASA_0"],
    ]);
    expect(r).toMatchObject({ iva: 80, total: 630 });
    expect(avisos(r, "R008")).toHaveLength(1);
    if (hayXmllint) expect(validarXml({ R008: xmlDe(r, 801) })).toEqual({});
  });

  it("R009 los servicios van con unidad de servicio", () => {
    const r = calc([{ ...renglon("C011"), unidad: "H87" }]);
    expect(bloqueos(r).map((a) => a.regla)).toContain("R009");
  });

  it("R010 unidad de venta de los productos", () => {
    expect(calc([renglon("C009")]).renglones[0].unidad).toBe("PR");
    const r = calc([{ ...renglon("C009"), unidad: "LTR" }]);
    expect(bloqueos(r).map((a) => a.regla)).toContain("R010");
  });

  it("R011 venta que nadie pidió facturar → factura global", () => {
    const venta = calc([renglon("C011"), renglon("C016", 50)], { receptor: null });
    expect(venta).toMatchObject({ ventaPublico: true, usoCfdi: "S01", puedeTimbrar: true });
    expect(avisos(venta, "R011")).toHaveLength(1);
    const ventas: VentaParaGlobal[] = [
      {
        id: "cmventamatriz0000000r011",
        creado: FECHA,
        formaPago: venta.formaPago,
        total: venta.total,
        renglones: venta.renglones.map((x) => ({ importe: x.importe, tratamientoIva: x.tratamiento })) as unknown as VentaParaGlobal["renglones"],
      },
    ];
    const g: GlobalGuardada = {
      serie: "G", folio: 1, timbrada: utc("2026-12-12T07:00:00Z"), creado: utc("2026-12-12T07:00:00Z"), lugarExpedicion: "06700",
      noCertificado: "30001000000500003416", emisorRfc: "CACX7605101P8", emisorNombre: "XOCHILT CASAS CHAVEZ", emisorRegimen: "612",
      periodicidad: "MENSUAL", meses: "12", anio: 2026,
    };
    const d = comprobanteDeGlobal(g, ventas);
    expect(d.total).toBe(venta.total);
    revisarComprobante(cfdiDesdeComprobante(d)); // el simulador la acepta
    const xml = xmlCfdi(d, timbreSimulado("0000000A-0000-4000-8000-000000001011", g.timbrada!));
    expect(xml).toContain('Periodicidad="04"');
    if (hayXmllint) expect(validarXml({ R011: xml })).toEqual({});
  });

  it("R012 acto médico exento solo con título, cédula y prestación directa", () => {
    expect(calc([renglon("C024")]).renglones[0].tratamiento).toBe("EXENTO");
    expect(renglon("C024", 580, { emisor: "otro" }).bloqueo?.motivo).toMatch(/título/);
    expect(renglon("C024", 580, { confirmacion: { prestador: "no" } }).bloqueo).not.toBeNull();
  });

  it("R013 cómo va el IVA en el XML: exento y tasa 0", () => {
    const r = calc([renglon("C024", 800), renglon("C007", 120)]);
    const xml = xmlDe(r, 1301);
    const traslados = [...xml.matchAll(/<cfdi:Concepto [\s\S]*?<\/cfdi:Concepto>/g)].map((m) => m[0].match(/<cfdi:Traslado [^>]*\/>/)![0]);
    expect(traslados[0]).toContain('TipoFactor="Exento"');
    expect(traslados[0]).not.toMatch(/TasaOCuota|Importe=/);
    expect(traslados[1]).toMatch(/TipoFactor="Tasa" TasaOCuota="0.000000" Importe="0.000000"/);
    expect(xml).toMatch(/<cfdi:Concepto [^>]*ObjetoImp="02"/);
    if (hayXmllint) expect(validarXml({ R013: xml })).toEqual({});
  });

  it("R014 consulta médica exenta a una empresa: solo ISR", () => {
    const r = calc([renglon("C024", 1000)], { receptor: EMPRESA, usoCfdi: "G03" });
    expect(r).toMatchObject({ subtotal: 1000, iva: 0, isrRetenido: 100, ivaRetenido: 0, total: 900 });
    expect(avisos(r, "R014")).toHaveLength(1);
    if (hayXmllint) expect(validarXml({ R014: xmlDe(r, 1401) })).toEqual({});
  });

  it("R015 consulta exenta y medicina a tasa 0 por separado", () => {
    const r = calc([renglon("C024", 800), renglon("C007", 120)]);
    expect(r.renglones.map((x) => x.tratamiento)).toEqual(["EXENTO", "TASA_0"]);
    expect(avisos(r, "R015")).toHaveLength(1);
    expect(r.total).toBe(920);
  });

  it("R016 una clínica S.A. de C.V. queda fuera: su RFC es de empresa", () => {
    expect(COBERTURA.R016.estado).toBe("FUERA_DE_ALCANCE");
    expect(validarRfc("EKU9003173C9")).toMatchObject({ valido: true, tipo: "MORAL" }); // el alta solo acepta persona física
  });

  it("R017 gasto por discapacidad (D02)", () => {
    const r = calc([renglon("C020")], { usoCfdi: "D02" });
    expect(r.puedeTimbrar).toBe(true);
    expect(avisos(r, "R017")[0]?.texto).toMatch(/institución pública/);
  });

  it("R018 lentes graduados", () => {
    const r = calc([renglon("C035", 2400)]);
    expect(avisos(r, "R018")[0]?.texto).toMatch(/2,500/);
    expect(calc([renglon("C036")]).avisos.some((a) => a.regla === "R018")).toBe(true);
  });

  it("R019 estímulo fronterizo: 8% solo con todo en regla", () => {
    const frontera = { zona: "FRONTERIZA_NORTE" as const, avisoFronterizo: true, acuseEstimulo: "ACUSE-1", codigoPostal: "22000" };
    const r = calc([renglon("C002")], { consultorio: frontera });
    expect(r.renglones[0].tratamiento).toBe("TASA_8");
    expect(r).toMatchObject({ subtotal: 537.04, iva: 42.96, total: 580 });
    const xml = xmlDe(r, 1901, "22000");
    expect(xml).toContain('TasaOCuota="0.080000"');
    if (hayXmllint) expect(validarXml({ R019: xml })).toEqual({});
    expect(calc([renglon("C002")], { consultorio: { ...frontera, acuseEstimulo: null } }).renglones[0].tratamiento).toBe("TASA_16");
    expect(calc([renglon("C002")], { consultorio: frontera, ahora: utc("2027-01-02T18:00:00Z") }).renglones[0].tratamiento).toBe("TASA_16");
    expect(calc([renglon("C024")], { consultorio: frontera }).renglones[0].tratamiento).toBe("EXENTO"); // lo exento no cambia
  });

  it("R020 cancelación: plazo y aceptación del paciente", () => {
    const timbrada = utc("2026-12-01T18:00:00Z");
    expect(limiteParaCancelar(timbrada).toISOString()).toBe("2027-05-01T06:00:00.000Z");
    expect(requiereAceptacion({ total: 1500, receptorRfc: PACIENTE.rfc, timbrada, ahora: FECHA })).toBe(true);
    const base = { estado: "TIMBRADA", timbrada, cancelacionSolicitada: null, metodoPago: "PPD", pagosActivos: 1 };
    expect(revisarCancelacion(base, FECHA)).toMatchObject({ ok: false });
    expect(revisarCancelacion({ ...base, pagosActivos: 0 }, FECHA)).toEqual({ ok: true });
    expect(revisarCancelacion({ ...base, pagosActivos: 0 }, utc("2027-05-02T18:00:00Z"))).toMatchObject({ ok: false });
  });
});

describe("matriz: el reporte legible está al día", () => {
  it("docs/matriz-de-pruebas.md se generó con las tablas actuales (si falla: npx tsx tests/casos/reporte.ts)", async () => {
    const { readFileSync } = await import("node:fs");
    const { matrizEnTexto } = await import("./casos/reporte");
    expect(readFileSync("docs/matriz-de-pruebas.md", "utf8")).toBe(matrizEnTexto());
  });
});
