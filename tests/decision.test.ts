import { describe, expect, it } from "vitest";
import catalogos from "../data/sat/catalogos.json";
import { decidir, ivaDeFactor, renglonDeDecision, type ArticuloParaDecision, type Confirmacion, type Resolucion } from "@/lib/catalogo/decision";
import { crearIndice } from "@/lib/catalogo/indice";
import { calcularFactura, type EntradaMotor } from "@/lib/fiscal/motor";
import { buscarClave } from "@/lib/sat/claves";
import { archivo, indice } from "./ayuda/catalogo";

const FECHA = new Date("2026-12-11T18:00:00Z");
const podologo = { titulo: "OTRO" as const, cedula: null };
const medico = { titulo: "MEDICO" as const, cedula: "12345678" };

function d(conceptoId: string, extra: { confirmacion?: Confirmacion; articulo?: ArticuloParaDecision | null; emisor?: typeof medico | typeof podologo; resoluciones?: Resolucion[]; idx?: typeof indice } = {}) {
  return decidir({
    indice: extra.idx ?? indice,
    profesionalId: "p1",
    emisor: extra.emisor ?? podologo,
    concepto: { id: `cp-${conceptoId}`, nombre: indice.concepto(conceptoId)?.nombre ?? conceptoId, conceptoId, confirmacion: extra.confirmacion ?? null, articulo: extra.articulo ?? null },
    resoluciones: extra.resoluciones ?? [],
    fecha: FECHA,
  });
}

const articulo = (conceptoId: string, claveSat: string, unidadVenta = "H87", estado: ArticuloParaDecision["estado"] = "IDENTIFICADO"): ArticuloParaDecision => ({
  id: `a-${claveSat}`, estado, conceptoId, claveSat, unidadVenta, fuenteClave: "XML_PROVEEDOR", version: 1, motivo: null,
});

const resolucion = (conceptoId: string, supuesto: string, extra: Partial<Resolucion> = {}): Resolucion => ({
  id: "r1", conceptoId, supuesto, profesionalId: null, claveSat: "85121807", unidad: "E48", factor: "Tasa", tasa: 0.16, documento: "Oficio de prueba 1", vigenteDesde: new Date("2026-01-01"), vigenteHasta: null, version: 1, ...extra,
});

function motor(renglones: EntradaMotor["renglones"], cambios: Partial<EntradaMotor> = {}) {
  return calcularFactura({
    emisor: { regimen: "612", cedula: null, sellosVencen: new Date("2030-01-01") },
    consultorio: { zona: "GENERAL", avisoFronterizo: false, codigoPostal: "06700" },
    receptor: { rfc: "MISC491214B86", nombre: "CECILIA MIRANDA SANCHEZ", regimen: "605", codigoPostal: "06300", persona: "FISICA" },
    renglones,
    pago: { forma: "28", pendiente: false },
    usoCfdi: "D01",
    usos: catalogos.usosCfdi,
    ahora: FECHA,
    ...cambios,
  });
}
const conEstimulo = (c: string) => buscarClave(c)?.estimuloFronterizo ?? null;
const renglon = (dec: ReturnType<typeof d>, precio = 600) => renglonDeDecision(dec, { id: "x", nombre: "x" }, { cantidad: 1, precio, precioConIva: true }, conEstimulo);

describe("C002: consulta podológica ordinaria", () => {
  it("si la ofrece es su atención ordinaria: 16% sin preguntar nada", () => {
    expect(d("C002")).toMatchObject({ ok: true, claveSat: "85121703", unidad: "E48", iva: "TASA_16" });
    expect(d("C002", { confirmacion: { ordinario: "si" } })).toMatchObject({ ok: true, iva: "TASA_16" });
  });
  it("una respuesta anterior pidiendo exención no la aplica: va al 16% y lo explica", () => {
    const r = d("C002", { confirmacion: { ordinario: "exencion_solicitada" } });
    expect(r).toMatchObject({ ok: true, iva: "TASA_16" });
    if (r.ok) expect(r.avisos.map((a) => a.texto).join(" ")).toMatch(/título de médico/);
  });
  it("una respuesta anterior de «no es este servicio» lo quita de la factura, sin revisión", () => {
    const r = d("C002", { confirmacion: { ordinario: "no" } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.faltantes[0].tipo).toBe("QUITAR");
  });
});

describe("C007: medicina vendida aparte", () => {
  it("sin artículo identificado no se emite", () => {
    expect(d("C007").ok).toBe(false);
    expect(d("C007", { articulo: articulo("C007", "51101805", "XTU", "PREGUNTA") }).ok).toBe(false);
  });
  it("artículo identificado: su clave y unidad, a tasa 0%", () => {
    expect(d("C007", { articulo: articulo("C007", "51101805", "XTU") })).toMatchObject({ ok: true, claveSat: "51101805", unidad: "XTU", iva: "TASA_0" });
  });
  it("artículo de otra familia no se factura con este concepto", () => {
    expect(d("C007", { articulo: articulo("C008", "53131614") }).ok).toBe(false);
  });
});

describe("insumo dentro de la consulta contra venta aparte", () => {
  it("lo que se usa en la consulta va en el precio del servicio", () => {
    const r = d("C007", { articulo: articulo("C007", "51101805", "XTU", "USO_INTERNO") });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.faltantes[0].tipo).toBe("QUITAR");
  });
  it("vendido aparte va en su propio renglón con su IVA", () => {
    const consulta = renglon(d("C002", { confirmacion: { ordinario: "si" } }));
    const medicina = renglon(d("C007", { articulo: articulo("C007", "51101805", "XTU") }), 120);
    const r = motor([consulta, medicina]);
    expect(r.renglones.map((x) => x.tratamiento)).toEqual(["TASA_16", "TASA_0"]);
    expect(r.avisos.map((a) => a.regla)).toContain("R008");
    expect(r.puedeTimbrar).toBe(true);
  });
});

describe("C013 y C040 se deciden con la respuesta, sin expediente", () => {
  it("medición incluida en la consulta no se cobra aparte", () => {
    const r = d("C013", { confirmacion: { incluida: "si" } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.faltantes[0].tipo).toBe("QUITAR");
  });
  it("medición cobrada aparte: asuntos nutricionales al 16%, como la consulta", () => {
    expect(d("C013", { confirmacion: { incluida: "no" } })).toMatchObject({ ok: true, claveSat: "85151600", iva: "TASA_16" });
  });
  it("una resolución documentada, si existe, manda sobre la regla general", () => {
    expect(d("C013", { confirmacion: { incluida: "no" }, resoluciones: [resolucion("C013", "AUTONOMO", { claveSat: "85151601" })] })).toMatchObject({ ok: true, claveSat: "85151601" });
  });
  it("ultrasonido o rayos X: pregunta estudio y qué se cobra", () => {
    expect(d("C040").ok).toBe(false);
    const sinAlcance = d("C040", { confirmacion: { estudio: "ultrasonido" } });
    expect(sinAlcance.ok).toBe(false);
    if (!sinAlcance.ok) expect(sinAlcance.pregunta?.campo).toBe("alcance");
  });
  it("solo la toma técnica: 16% con la clave del estudio", () => {
    expect(d("C040", { confirmacion: { estudio: "ultrasonido", alcance: "TOMA_TECNICA" } })).toMatchObject({ ok: true, claveSat: "85121807", iva: "TASA_16" });
    expect(d("C040", { confirmacion: { estudio: "rayos_x", alcance: "TOMA_TECNICA" } })).toMatchObject({ ok: true, claveSat: "85121808", iva: "TASA_16" });
  });
  it("diagnóstico de médico con título y cédula: exento (R012); sin título pide registrarlo", () => {
    const r = d("C040", { emisor: medico, confirmacion: { estudio: "rayos_x", alcance: "AMBOS" } });
    expect(r).toMatchObject({ ok: true, claveSat: "85121808", iva: "EXENTO" });
    if (r.ok) expect(r.copia.reglas).toContain("R012");
    const sinTitulo = d("C040", { confirmacion: { estudio: "ultrasonido", alcance: "DIAGNOSTICO" } });
    expect(sinTitulo.ok).toBe(false);
    if (!sinTitulo.ok) expect(sinTitulo.faltantes[0].tipo).toBe("PERFIL");
  });
});

describe("exento contra tasa 0", () => {
  it("consulta médica con título, cédula y prestador: exenta (R012, R013)", () => {
    const r = d("C024", { emisor: medico, confirmacion: { prestador: "si" } });
    expect(r).toMatchObject({ ok: true, iva: "EXENTO" });
    if (r.ok) expect(r.copia.reglas).toEqual(expect.arrayContaining(["R012", "R013"]));
  });
  it("sin título de médico no se exenta", () => {
    const r = d("C024", { confirmacion: { prestador: "si" } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.faltantes.map((f) => f.tipo)).toEqual(["PERFIL", "PERFIL"]);
  });
  it("médico que vende medicina: exento y 0% en renglones separados (R015)", () => {
    const r = motor([renglon(d("C024", { emisor: medico, confirmacion: { prestador: "si" } })), renglon(d("C007", { articulo: articulo("C007", "51101805", "XTU") }), 100)]);
    expect(r.renglones.map((x) => x.tratamiento)).toEqual(["EXENTO", "TASA_0"]);
    expect(r.avisos.map((a) => a.regla)).toContain("R015");
  });
  it("una tasa nula nunca se vuelve 0", () => {
    expect(ivaDeFactor("Tasa", null)).toBeNull();
    expect(ivaDeFactor("RESOLVER", null)).toBeNull();
    expect(ivaDeFactor("Exento", 0)).toBeNull();
  });
});

describe("frontera (R019)", () => {
  const consulta = () => renglon(d("C002", { confirmacion: { ordinario: "si" } }));
  it("sin acuse del aviso: 16% general con la razón", () => {
    const r = motor([consulta()], { consultorio: { zona: "FRONTERIZA_NORTE", avisoFronterizo: true, codigoPostal: "22000" } });
    expect(r.renglones[0].tratamiento).toBe("TASA_16");
    expect(r.avisos.find((a) => a.regla === "R019")?.texto).toMatch(/acuse/);
  });
  it("con aviso, acuse y dentro de la vigencia: 8%", () => {
    const r = motor([consulta()], { consultorio: { zona: "FRONTERIZA_NORTE", avisoFronterizo: true, acuseEstimulo: "ACUSE-123", codigoPostal: "22000" } });
    expect(r.renglones[0].tratamiento).toBe("TASA_8");
  });
  it("fuera de la vigencia del decreto: 16%", () => {
    const r = motor([consulta()], { ahora: new Date("2027-01-02T18:00:00Z"), consultorio: { zona: "FRONTERIZA_NORTE", avisoFronterizo: true, acuseEstimulo: "ACUSE-123", codigoPostal: "22000" } });
    expect(r.renglones[0].tratamiento).toBe("TASA_16");
  });
});

describe("bloqueos y avisos", () => {
  it("un renglón bloqueado conserva su cargo y no deja timbrar", () => {
    const r = motor([renglon(d("C007"), 150)]);
    expect(r.puedeTimbrar).toBe(false);
    expect(r.renglones[0].importe).toBeGreaterThan(0);
    expect(r.avisos[0]).toMatchObject({ categoria: "emision", nivel: "bloqueo" });
    expect(r.avisos[0].faltantes?.[0].href).toMatch(/catalogo|productos/);
  });
  it("precio en cero es un error distinto a precio faltante", () => {
    const sin = motor([renglon(d("C002", { confirmacion: { ordinario: "si" } }), NaN)]);
    const cero = motor([renglon(d("C002", { confirmacion: { ordinario: "si" } }), 0)]);
    expect(sin.avisos.find((a) => a.nivel === "bloqueo")?.texto).toMatch(/Pon el precio/);
    expect(cero.avisos.find((a) => a.nivel === "bloqueo")?.texto).toMatch(/no puede ser cero/);
  });
  it("los avisos de deducción van aparte de los errores de emisión", () => {
    const nutricion = renglon(d("C011"));
    const r = motor([nutricion], { pago: { forma: "01", pendiente: false } });
    expect(r.puedeTimbrar).toBe(true);
    const ded = r.avisos.filter((a) => a.categoria === "deducibilidad").map((a) => a.regla);
    expect(ded).toEqual(expect.arrayContaining(["R002", "R003"]));
  });
  it("un control desconocido bloquea con mensaje claro", () => {
    const datos = structuredClone(archivo.datos);
    datos.Perfiles.find((p) => p.perfil_id === "F002")!.control = "NUEVO_CONTROL";
    const r = d("C002", { idx: crearIndice("prueba", datos), confirmacion: { ordinario: "si" } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toMatch(/no sabe aplicar/);
  });
  it("las retenciones a empresa se calculan una sola vez por renglón (R006, R014)", () => {
    const empresa = { rfc: "EKU9003173C9", nombre: "ESCUELA KEMPER URGATE", regimen: "601", codigoPostal: "42501", persona: "MORAL" as const };
    const r = motor([renglon(d("C002", { confirmacion: { ordinario: "si" } }))], { receptor: empresa, usoCfdi: "G03" });
    expect(r.renglones[0]).toMatchObject({ tasaIsrRetenido: 0.1, tasaIvaRetenido: 0.106667 });
    expect(r.avisos.filter((a) => a.regla === "R006")).toHaveLength(1);
    const m = motor([renglon(d("C024", { emisor: medico, confirmacion: { prestador: "si" } }))], { receptor: empresa, usoCfdi: "G03" });
    expect(m.renglones[0]).toMatchObject({ tasaIsrRetenido: 0.1, tasaIvaRetenido: 0 });
    expect(m.avisos.map((a) => a.regla)).toContain("R014");
  });
});

describe("las marcas de revisión del catálogo", () => {
  const marcados = archivo.datos.Maestro.filter((c) => c.revision !== "NINGUNA");
  it("son las 19 fichas de producto: ningún servicio queda esperando una revisión", () => {
    expect(marcados).toHaveLength(19);
    expect(marcados.filter((c) => c.revision === "FICHA").map((c) => c.concepto_id)).toEqual(["C007", "C008", "C009", "C010", "C015", "C016", "C041", "C043", "C044", "C045", "C046", "C047", "C048", "C049", "C050", "C051", "C052", "C053", "C054"]);
  });
  it.each(marcados.map((c) => c.concepto_id))("%s no se emite sin resolver su marca, y tiene ruta", (id) => {
    const r = d(id);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.faltantes.length).toBeGreaterThan(0);
      expect(r.faltantes.every((f) => f.texto.length > 0)).toBe(true);
    }
  });
});
