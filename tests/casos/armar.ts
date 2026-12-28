// Arma una factura completa para un caso de la matriz: decisión del catálogo → motor → comprobante para el
// proveedor → revisión del simulador → XML del CFDI 4.0 con timbre de prueba. Todo puro, sin base de datos.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, copyFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import catalogos from "../../data/sat/catalogos.json";
import { decidir, renglonDeDecision } from "@/lib/catalogo/decision";
import { construirCfdi, totalesDelCfdi } from "@/lib/facturacion/cfdi";
import { revisarComprobante } from "@/lib/facturacion/revision";
import { timbreSimulado, xmlCfdi, type DatosComprobante } from "@/lib/facturacion/xml";
import { calcularFactura, type EntradaMotor, type RenglonEntrada } from "@/lib/fiscal/motor";
import { buscarClave } from "@/lib/sat/claves";
import { indice } from "../ayuda/catalogo";
import { articuloDe, EMISORES, resolucionesDe, type CasoConcepto } from "./conceptos";

export const FECHA = new Date("2026-12-11T18:00:00Z");
export const PACIENTE = { rfc: "MISC491214B86", nombre: "CECILIA MIRANDA SANCHEZ", regimen: "605", codigoPostal: "06300", persona: "FISICA" as const };
export const EMPRESA = { rfc: "EKU9003173C9", nombre: "ESCUELA KEMPER URGATE", regimen: "601", codigoPostal: "42501", persona: "MORAL" as const };
export const EMISOR_FISCAL = { rfc: "CACX7605101P8", nombre: "XOCHILT CASAS CHAVEZ" };

export const conEstimulo = (c: string) => buscarClave(c)?.estimuloFronterizo ?? null;

export function decisionDe(c: CasoConcepto) {
  const cat = indice.concepto(c.conceptoId);
  return decidir({
    indice,
    profesionalId: "p-matriz",
    emisor: EMISORES[c.emisor],
    concepto: { id: `cp-${c.conceptoId}`, nombre: cat?.nombre ?? c.conceptoId, conceptoId: c.conceptoId, confirmacion: c.confirmacion ?? null, articulo: articuloDe(c) },
    resoluciones: resolucionesDe(c),
    fecha: FECHA,
  });
}

export function renglonDe(c: CasoConcepto, precio = 580): RenglonEntrada {
  const d = decisionDe(c);
  const cat = indice.concepto(c.conceptoId);
  return renglonDeDecision(d, { id: `cp-${c.conceptoId}`, nombre: cat?.nombre ?? c.conceptoId }, { cantidad: 1, precio, precioConIva: true, descripcion: c.articulo?.descripcion }, conEstimulo);
}

export function entradaMotor(renglones: RenglonEntrada[], cambios: Partial<EntradaMotor> = {}): EntradaMotor {
  return {
    emisor: { regimen: "612", cedula: "12345678", sellosVencen: new Date("2030-01-01") },
    consultorio: { zona: "GENERAL", avisoFronterizo: false, codigoPostal: "06700" },
    receptor: PACIENTE,
    renglones,
    pago: { forma: "28", pendiente: false },
    usoCfdi: "D01",
    usos: catalogos.usosCfdi,
    ahora: FECHA,
    ...cambios,
  };
}

/** El XML timbrado (de prueba) del resultado del motor, igual que el que entrega el simulador. */
export function xmlDe(r: ReturnType<typeof calcularFactura>, folio: number, lugar = "06700"): string {
  const cfdi = construirCfdi(r, { serie: "T", folio });
  revisarComprobante(cfdi); // lanza ErrorTimbrado si el simulador lo rechazaría
  if (totalesDelCfdi(cfdi).total !== r.total) throw new Error("El total del comprobante no cuadra con el del motor");
  const uuid = `0000000A-0000-4000-8000-${String(folio).padStart(12, "0")}`;
  return xmlCfdi(comprobanteDe(r, folio, lugar), timbreSimulado(uuid, FECHA));
}

/** Los datos del comprobante como los guarda Fissa (para el XML del simulador y el complemento de pago). */
export function comprobanteDe(r: ReturnType<typeof calcularFactura>, folio: number, lugar = "06700"): DatosComprobante {
  return {
    serie: "T",
    folio,
    fecha: FECHA,
    lugarExpedicion: lugar,
    formaPago: r.formaPago,
    metodoPago: r.metodoPago,
    usoCfdi: r.usoCfdi,
    noCertificado: "30001000000500003416",
    emisor: { ...EMISOR_FISCAL, regimen: "612" },
    receptor: { rfc: r.receptor.rfc, nombre: r.receptor.nombre, regimen: r.receptor.regimen, codigoPostal: r.receptor.codigoPostal },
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

// ── Validación contra los esquemas oficiales del SAT (cfdv40.xsd y TimbreFiscalDigitalv11.xsd) ──

export const hayXmllint = (() => {
  try {
    execFileSync("xmllint", ["--version"], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
})();

let carpetaEsquemas: string | null = null;
function esquemas(): string {
  if (carpetaEsquemas) return carpetaEsquemas;
  const dir = join(tmpdir(), "fissa-xsd");
  mkdirSync(dir, { recursive: true });
  const origen = "tests/fixtures/xsd";
  for (const f of ["cfdv40.xsd", "tdCFDI.xsd", "TimbreFiscalDigitalv11.xsd", "Pagos20.xsd", "catPagos.xsd"]) copyFileSync(join(origen, f), join(dir, f));
  if (!existsSync(join(dir, "catCFDI.xsd"))) writeFileSync(join(dir, "catCFDI.xsd"), gunzipSync(readFileSync(join(origen, "catCFDI.xsd.gz"))));
  writeFileSync(
    join(dir, "todo.xsd"),
    `<?xml version="1.0" encoding="UTF-8"?>
<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">
  <xs:import namespace="http://www.sat.gob.mx/cfd/4" schemaLocation="cfdv40.xsd"/>
  <xs:import namespace="http://www.sat.gob.mx/TimbreFiscalDigital" schemaLocation="TimbreFiscalDigitalv11.xsd"/>
  <xs:import namespace="http://www.sat.gob.mx/Pagos20" schemaLocation="Pagos20.xsd"/>
</xs:schema>`,
  );
  carpetaEsquemas = dir;
  return dir;
}

/** Valida varios XML de una vez (el catálogo de claves pesa: cargarlo una vez por lote). Devuelve los que fallan. */
export function validarXml(xmls: Record<string, string>): Record<string, string> {
  const dir = esquemas();
  const trabajo = mkdtempSync(join(tmpdir(), "fissa-cfdi-"));
  const archivos = Object.entries(xmls).map(([nombre, xml]) => {
    const ruta = join(trabajo, `${nombre}.xml`);
    writeFileSync(ruta, xml);
    return [nombre, ruta] as const;
  });
  let salida = "";
  try {
    execFileSync("xmllint", ["--noout", "--nonet", "--schema", join(dir, "todo.xsd"), ...archivos.map(([, r]) => r)], { stdio: "pipe", maxBuffer: 50 * 1024 * 1024 });
  } catch (e) {
    salida = String((e as { stderr?: Buffer }).stderr ?? e);
  }
  const fallas: Record<string, string> = {};
  for (const [nombre, ruta] of archivos) {
    if (salida.includes(`${ruta} fails to validate`)) fallas[nombre] = salida.split("\n").filter((l) => l.startsWith(ruta) && !l.includes("fails to validate")).join("\n") || "no valida";
  }
  if (salida && Object.keys(fallas).length === 0 && !/validates/.test(salida)) fallas["(xmllint)"] = salida.slice(0, 500);
  return fallas;
}
