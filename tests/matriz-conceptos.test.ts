// Bloque 10: un caso por cada concepto del catálogo maestro, de la decisión al XML validado contra el esquema del SAT.
import { describe, expect, it } from "vitest";
import { calcularFactura } from "@/lib/fiscal/motor";
import { archivo } from "./ayuda/catalogo";
import { decisionDe, entradaMotor, hayXmllint, renglonDe, validarXml, xmlDe } from "./casos/armar";
import { CASOS_BLOQUEO, CASOS_CONCEPTOS } from "./casos/conceptos";

const conceptosDeLaHoja = archivo.datos.Maestro.map((c) => c.concepto_id);

describe("matriz: cobertura de la hoja «Maestro»", () => {
  it("hay exactamente un caso principal por cada concepto, y ninguno de más", () => {
    const conCaso = CASOS_CONCEPTOS.map((c) => c.conceptoId);
    expect(new Set(conCaso).size).toBe(conCaso.length);
    expect([...conCaso].sort()).toEqual([...conceptosDeLaHoja].sort());
  });

  it("los casos de bloqueo son de conceptos que existen", () => {
    for (const c of CASOS_BLOQUEO) expect(conceptosDeLaHoja).toContain(c.conceptoId);
  });
});

describe("matriz: cada concepto se decide como dice la hoja", () => {
  it.each(CASOS_CONCEPTOS.map((c) => [`${c.conceptoId} ${c.caso}`, c] as const))("%s", (_, c) => {
    const d = decisionDe(c);
    if (!c.esperado.emite) throw new Error("los casos principales emiten");
    if (!d.ok) throw new Error(`${c.conceptoId} no se emitió: ${d.motivo}`);
    expect({ clave: d.claveSat, unidad: d.unidad, iva: d.iva }).toEqual({ clave: c.esperado.clave, unidad: c.esperado.unidad, iva: c.esperado.iva });
    expect(d.copia.conceptoRef).toBe(c.conceptoId);
    expect(d.copia.reglas).toContain(d.tipo === "SERVICIO" ? "R009" : "R010");
    if (c.esperado.regla) expect(d.copia.reglas).toContain(c.esperado.regla);
    if (d.iva === "EXENTO") expect(d.copia.reglas).toContain("R013");
  });
});

describe("matriz: lo que no se debe poder facturar así", () => {
  it.each(CASOS_BLOQUEO.map((c) => [`${c.conceptoId} ${c.caso}`, c] as const))("%s", (_, c) => {
    const d = decisionDe(c);
    if (c.esperado.emite) throw new Error("los casos de bloqueo no emiten");
    expect(d.ok).toBe(false);
    if (d.ok) return;
    expect(d.motivo + " " + d.faltantes.map((f) => f.texto).join(" ")).toMatch(c.esperado.motivo);
    if (c.esperado.pregunta) expect(d.pregunta?.campo).toBe(c.esperado.pregunta);
    // Un bloqueo nunca se timbra
    const r = calcularFactura(entradaMotor([renglonDe(c)]));
    expect(r.puedeTimbrar).toBe(false);
  });
});

describe("matriz: factura completa de cada concepto", () => {
  const facturas = CASOS_CONCEPTOS.map((c, i) => {
    const r = calcularFactura(entradaMotor([renglonDe(c)]));
    return { c, r, folio: i + 1 };
  });

  it("todas se pueden timbrar, con el IVA que toca y el total que paga el paciente", () => {
    for (const { c, r } of facturas) {
      expect(r.puedeTimbrar, `${c.conceptoId}: ${r.avisos.filter((a) => a.nivel === "bloqueo").map((a) => a.texto).join(" ")}`).toBe(true);
      expect(r.total, c.conceptoId).toBe(580); // precio con IVA incluido y paciente persona física: paga lo capturado
      const esperado = c.esperado.emite ? c.esperado.iva : null;
      expect(r.iva, c.conceptoId).toBe(esperado === "TASA_16" ? 80 : 0);
      expect(r.renglones[0].tratamiento, c.conceptoId).toBe(esperado);
    }
  });

  it("el simulador acepta cada comprobante y su XML pasa el esquema oficial del SAT (cfdv40.xsd)", () => {
    const xmls = Object.fromEntries(facturas.map(({ c, r, folio }) => [c.conceptoId, xmlDe(r, folio)]));
    for (const [id, xml] of Object.entries(xmls)) {
      const caso = CASOS_CONCEPTOS.find((c) => c.conceptoId === id)!;
      if (!caso.esperado.emite) continue;
      expect(xml, id).toContain(`ClaveProdServ="${caso.esperado.clave}"`);
      expect(xml, id).toContain(`ClaveUnidad="${caso.esperado.unidad}"`);
      expect(xml, id).toContain(caso.esperado.iva === "EXENTO" ? 'TipoFactor="Exento"' : `TasaOCuota="${caso.esperado.iva === "TASA_0" ? "0.000000" : "0.160000"}"`);
    }
    if (!hayXmllint) return console.warn("Sin xmllint: se salta la validación contra el esquema del SAT.");
    expect(validarXml(xmls)).toEqual({});
  }, 120_000);

  it("la validación sí detecta un XML que el SAT rechazaría", () => {
    if (!hayXmllint) return;
    const bueno = xmlDe(facturas[0].r, 999);
    const fallas = validarXml({ bueno, unidad: bueno.replace('ClaveUnidad="E48"', 'ClaveUnidad="ZZZ"'), clave: bueno.replace('ClaveProdServ="85121703"', 'ClaveProdServ="99999999"') });
    expect(Object.keys(fallas).sort()).toEqual(["clave", "unidad"]);
  }, 120_000);

  it("con una empresa como cliente también pasan, con sus retenciones (612)", () => {
    const xmls: Record<string, string> = {};
    for (const { c, folio } of facturas) {
      const r = calcularFactura(entradaMotor([renglonDe(c)], { receptor: { rfc: "EKU9003173C9", nombre: "ESCUELA KEMPER URGATE", regimen: "601", codigoPostal: "42501", persona: "MORAL" }, usoCfdi: "G03" }));
      expect(r.puedeTimbrar, c.conceptoId).toBe(true);
      const servicio = r.renglones[0].tipo === "SERVICIO";
      expect(r.isrRetenido > 0, c.conceptoId).toBe(servicio); // 612: 10% de ISR en servicios
      expect(r.ivaRetenido > 0, c.conceptoId).toBe(servicio && r.renglones[0].tratamiento === "TASA_16");
      xmls[`${c.conceptoId}-empresa`] = xmlDe(r, 100 + folio);
    }
    if (hayXmllint) expect(validarXml(xmls)).toEqual({});
  }, 120_000);
});
