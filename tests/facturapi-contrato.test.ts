// Bloque 11: prueba de contrato contra FacturAPI en modo de pruebas (las facturas no van al SAT ni gastan timbres).
// Manda la matriz del bloque 10 a FacturAPI y compara: total, claves, IVA y XML contra el esquema del SAT.
// No corre sola: pide red y la llave Test.
//   FISSA_FACTURAPI=1 FACTURAPI_LLAVE_PRUEBAS=sk_test_... npx vitest run tests/facturapi-contrato.test.ts
import { describe, expect, it } from "vitest";
import { comprobanteDeGlobal, impuestosDeDocumento, type GlobalGuardada, type VentaParaGlobal } from "@/lib/facturacion/comprobante";
import { cfdiDePago, cfdiDesdeComprobante, construirCfdi } from "@/lib/facturacion/cfdi";
import { cancelarEnFacturapi, descargarXmlFacturapi, esDeFacturapiPruebas, timbrarEnFacturapi } from "@/lib/facturacion/facturapi";
import { ErrorTimbrado } from "@/lib/facturacion/revision";
import { calcularFactura } from "@/lib/fiscal/motor";
import { comprobanteDe, EMPRESA, entradaMotor, FECHA, hayXmllint, PACIENTE, renglonDe, validarXml } from "./casos/armar";
import { CASOS_CONCEPTOS } from "./casos/conceptos";

const activo = process.env.FISSA_FACTURAPI === "1" && Boolean(process.env.FACTURAPI_LLAVE_PRUEBAS) && process.env.FACTURAPI_MODO !== "produccion";
const serie = "FT"; // serie propia de la prueba de contrato
const folioBase = Math.floor(Date.now() / 1000) % 1_000_000;
const caso = (id: string) => CASOS_CONCEPTOS.find((c) => c.conceptoId === id)!;
const LUGAR = "06700";

describe.skipIf(!activo)("contrato con FacturAPI (modo de pruebas)", () => {
  const xmls: Record<string, string> = {};

  it("cada concepto de la matriz: FacturAPI lo timbra con el total, la clave y el IVA de Fissa", async () => {
    let i = 0;
    for (const c of CASOS_CONCEPTOS) {
      if (!c.esperado.emite) continue;
      const r = calcularFactura(entradaMotor([renglonDe(c)]));
      const t = await timbrarEnFacturapi(construirCfdi(r, { serie, folio: folioBase + i++, lugarExpedicion: LUGAR }));
      expect(esDeFacturapiPruebas(t.id), c.conceptoId).toBe(true);
      expect(t.total, c.conceptoId).toBe(r.total);
      expect(t.datos.total, c.conceptoId).toBe(r.total);
      expect(t.datos.lugarExpedicion, c.conceptoId).toBe(LUGAR);
      expect(t.xml, c.conceptoId).toContain(`ClaveProdServ="${c.esperado.clave}"`);
      expect(t.xml, c.conceptoId).toContain(`ClaveUnidad="${c.esperado.unidad}"`);
      expect(t.xml, c.conceptoId).toContain(c.esperado.iva === "EXENTO" ? 'TipoFactor="Exento"' : `TasaOCuota="${c.esperado.iva === "TASA_0" ? "0.000000" : "0.160000"}"`);
      xmls[c.conceptoId] = t.xml;
    }
  }, 600_000);

  it("reglas con dinero de por medio: retenciones, mixta, exento con tasa 0 y frontera", async () => {
    const casos = {
      R006: calcularFactura(entradaMotor([renglonDe(caso("C017"))], { receptor: EMPRESA, usoCfdi: "G03" })),
      R014: calcularFactura(entradaMotor([renglonDe(caso("C024"), 1000)], { receptor: EMPRESA, usoCfdi: "G03" })),
      R008: calcularFactura(entradaMotor([renglonDe(caso("C011")), renglonDe(caso("C016"), 50)])),
      R015: calcularFactura(entradaMotor([renglonDe(caso("C024"), 800), renglonDe(caso("C007"), 120)])),
      R019: calcularFactura(
        entradaMotor([renglonDe(caso("C002"))], { consultorio: { zona: "FRONTERIZA_NORTE", avisoFronterizo: true, acuseEstimulo: "ACUSE-1", codigoPostal: "22000" } }),
      ),
    };
    let i = 100;
    for (const [regla, r] of Object.entries(casos)) {
      const t = await timbrarEnFacturapi(construirCfdi(r, { serie, folio: folioBase + i++, lugarExpedicion: regla === "R019" ? "22000" : LUGAR }));
      expect(t.total, regla).toBe(r.total);
      xmls[regla] = t.xml;
    }
    expect(xmls.R006).toMatch(/TotalImpuestosRetenidos="103.33"/);
    expect(xmls.R019).toContain('TasaOCuota="0.080000"');
  }, 300_000);

  it("pago pendiente y su complemento de pago", async () => {
    const r = calcularFactura(entradaMotor([renglonDe(caso("C011"))], { pago: { forma: null, pendiente: true } }));
    const factura = await timbrarEnFacturapi(construirCfdi(r, { serie, folio: folioBase + 200, lugarExpedicion: LUGAR }));
    expect(factura.xml).toContain('MetodoPago="PPD"');
    const d = comprobanteDe(r, folioBase + 200);
    const pago = await timbrarEnFacturapi(
      cfdiDePago({
        serie,
        folio: folioBase + 201,
        fecha: FECHA,
        lugarExpedicion: LUGAR,
        noCertificado: "",
        emisor: d.emisor,
        receptor: d.receptor,
        fechaPago: FECHA,
        formaPago: "03",
        monto: 300,
        documento: {
          uuid: factura.uuid,
          serie,
          folio: folioBase + 200,
          total: r.total,
          parcialidad: 1,
          saldoAnterior: r.total,
          pagado: 300,
          saldoInsoluto: r.total - 300,
          impuestos: impuestosDeDocumento(d.renglones),
        },
      }),
    );
    expect(pago.xml).toContain("pago20:Pagos");
    expect(pago.xml).toContain(`IdDocumento="${factura.uuid}"`);
    xmls.pago = pago.xml;
  }, 120_000);

  it("factura global de las ventas al público", async () => {
    const venta = calcularFactura(entradaMotor([renglonDe(caso("C011")), renglonDe(caso("C016"), 50)], { receptor: null }));
    const ventas: VentaParaGlobal[] = [
      {
        id: `cmcontrato${folioBase}`.padEnd(25, "0"),
        creado: FECHA,
        formaPago: venta.formaPago,
        total: venta.total,
        renglones: venta.renglones.map((x) => ({ importe: x.importe, tratamientoIva: x.tratamiento })) as unknown as VentaParaGlobal["renglones"],
      },
    ];
    const g: GlobalGuardada = {
      serie, folio: folioBase + 300, timbrada: null, creado: FECHA, lugarExpedicion: LUGAR, noCertificado: null,
      emisorRfc: null, emisorNombre: null, emisorRegimen: null, periodicidad: "MENSUAL", meses: "12", anio: 2026,
    };
    const d = comprobanteDeGlobal(g, ventas);
    const t = await timbrarEnFacturapi(cfdiDesdeComprobante(d));
    expect(t.total).toBe(d.total);
    expect(t.xml).toMatch(/InformacionGlobal[^>]*Periodicidad="04"/);
    xmls.global = t.xml;
  }, 120_000);

  it("todos los XML que devolvió FacturAPI pasan el esquema oficial del SAT", () => {
    expect(Object.keys(xmls).length).toBeGreaterThan(40);
    if (hayXmllint) expect(validarXml(xmls)).toEqual({});
  }, 120_000);

  it("cancelar una factura y volver a bajar su XML", async () => {
    const r = calcularFactura(entradaMotor([renglonDe(caso("C011"), 300)]));
    const t = await timbrarEnFacturapi(construirCfdi(r, { serie, folio: folioBase + 400, lugarExpedicion: LUGAR }));
    expect(["cancelada", "pendiente"]).toContain(await cancelarEnFacturapi(t.id, "02"));
    // El XML de FacturAPI trae el UUID en minúsculas y su respuesta en mayúsculas: Fissa guarda y muestra mayúsculas.
    expect((await descargarXmlFacturapi(t.id)).toUpperCase()).toContain(t.uuid.toUpperCase());
  }, 120_000);

  it("un rechazo llega como ErrorTimbrado con el mensaje de FacturAPI", async () => {
    const r = calcularFactura(entradaMotor([renglonDe(caso("C011"))]));
    const cfdi = construirCfdi(r, { serie, folio: folioBase + 500, lugarExpedicion: LUGAR });
    cfdi.items[0].product.product_key = "99999999"; // clave que no existe en el catálogo del SAT
    const e = await timbrarEnFacturapi(cfdi).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorTimbrado);
    console.log("Clave inexistente →", (e as Error).message);
  }, 60_000);

  it("un RFC con el dígito verificador equivocado: ¿lo rechaza FacturAPI de pruebas?", async () => {
    // Hallazgo: FacturAPI de pruebas lo timbró. La revisión propia de Fissa al capturar al paciente es la que lo detiene.
    const r = calcularFactura(entradaMotor([renglonDe(caso("C011"))]));
    const cfdi = construirCfdi(r, { serie, folio: folioBase + 501, lugarExpedicion: LUGAR });
    cfdi.customer.tax_id = "MISC491214B87";
    const e = await timbrarEnFacturapi(cfdi).then(() => null, (x: unknown) => x);
    console.log("RFC con dígito equivocado →", e instanceof ErrorTimbrado ? `rechazo: ${e.message}` : "FacturAPI de pruebas lo timbró");
  }, 60_000);

  it("el nombre que no corresponde al RFC de prueba: ¿lo rechaza FacturAPI de pruebas?", async () => {
    const r = calcularFactura(entradaMotor([renglonDe(caso("C011"))], { receptor: { ...PACIENTE, nombre: "CECILIA MIRANDA" } }));
    const e = await timbrarEnFacturapi(construirCfdi(r, { serie, folio: folioBase + 600, lugarExpedicion: LUGAR })).then(
      () => null,
      (x: unknown) => x,
    );
    // Solo se registra: decide si el simulador debe seguir rechazándolo igual.
    console.log("Nombre distinto al del RFC de prueba →", e instanceof ErrorTimbrado ? `rechazo: ${e.message}` : "FacturAPI de pruebas lo timbró");
  }, 60_000);
});
