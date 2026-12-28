// Cliente de FacturAPI (https://www.facturapi.io/v2). Sin base de datos: lo usa el proveedor y la prueba de contrato.
//
// Modos:
// - «pruebas»: la llave Test de la organización. Las facturas no van al SAT ni tienen validez fiscal.
// - «produccion»: timbrado real. Queda bloqueado mientras FACTURAPI_MODO no diga «produccion» de forma explícita.
//
// Cada comprobante recuerda con qué modo se timbró: en Fissa su id se guarda como «test_<id>» si fue de prueba.
// Así descargarlo o cancelarlo va siempre con la llave correcta, aunque después se cambie de modo.
import { ErrorTimbrado } from "./revision";
import type { CfdiEntrada, CfdiPago } from "./cfdi";

export type ModoFacturapi = "pruebas" | "produccion";

const BASE = process.env.FACTURAPI_URL ?? "https://www.facturapi.io/v2";
const PREFIJO_PRUEBAS = "test_";

export function modoFacturapi(): ModoFacturapi {
  return process.env.FACTURAPI_MODO === "produccion" ? "produccion" : "pruebas";
}

function llave(modo: ModoFacturapi): string {
  const v = modo === "produccion" ? process.env.FACTURAPI_LLAVE_PRODUCCION : process.env.FACTURAPI_LLAVE_PRUEBAS;
  if (!v) throw new Error(`Falta la llave de FacturAPI para ${modo} (${modo === "produccion" ? "FACTURAPI_LLAVE_PRODUCCION" : "FACTURAPI_LLAVE_PRUEBAS"}).`);
  if (modo === "produccion" && v.startsWith("sk_test_")) throw new Error("FACTURAPI_LLAVE_PRODUCCION es una llave de prueba.");
  if (modo === "pruebas" && v.startsWith("sk_live_")) throw new Error("FACTURAPI_LLAVE_PRUEBAS es una llave de producción: el modo de pruebas no la usa.");
  return v;
}

/** El id como se guarda en Fissa (con el modo) y como lo conoce FacturAPI. */
export const idGuardado = (id: string, modo: ModoFacturapi) => (modo === "pruebas" ? PREFIJO_PRUEBAS + id : id);
export function deIdGuardado(guardado: string): { id: string; modo: ModoFacturapi } {
  return guardado.startsWith(PREFIJO_PRUEBAS) ? { id: guardado.slice(PREFIJO_PRUEBAS.length), modo: "pruebas" } : { id: guardado, modo: "produccion" };
}
export const esDeFacturapiPruebas = (guardado: string | null | undefined) => Boolean(guardado?.startsWith(PREFIJO_PRUEBAS));

/** Error de configuración o de conexión: no es un rechazo del comprobante. */
export class ErrorConexionFacturapi extends Error {}

async function pedir(modo: ModoFacturapi, metodo: "GET" | "POST" | "DELETE", ruta: string, cuerpo?: unknown): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(BASE + ruta, {
      method: metodo,
      headers: { Authorization: `Bearer ${llave(modo)}`, ...(cuerpo ? { "Content-Type": "application/json" } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      signal: AbortSignal.timeout(45_000),
    });
  } catch (e) {
    throw new ErrorConexionFacturapi(`Sin conexión con FacturAPI: ${e instanceof Error ? e.message : e}`);
  }
  if (res.ok) return res;
  const texto = await res.text();
  let mensaje = texto;
  try {
    mensaje = (JSON.parse(texto) as { message?: string }).message ?? texto;
  } catch {}
  if (res.status === 401 || res.status === 403) throw new ErrorConexionFacturapi(`FacturAPI no aceptó la llave (${res.status}): ${mensaje}`);
  if (res.status >= 500 || res.status === 429) throw new ErrorConexionFacturapi(`FacturAPI no respondió bien (${res.status}): ${mensaje}`);
  // 400, 404, 409…: FacturAPI o el SAT rechazaron el comprobante. Sus mensajes ya vienen en español.
  throw new ErrorTimbrado("proveedor", mensaje.trim() || `FacturAPI respondió ${res.status}.`);
}

type FacturaFacturapi = {
  id: string;
  uuid: string;
  total: number;
  date: string;
  livemode: boolean;
  status: "valid" | "canceled" | "draft" | "pending";
  cancellation_status?: "none" | "pending" | "accepted" | "rejected" | "expired" | "verifying";
};

export type DatosDelXml = { emisor: { rfc: string; nombre: string; regimen: string }; lugarExpedicion: string; noCertificado: string; total: number };

const atributo = (etiqueta: string, nombre: string) => etiqueta.match(new RegExp(`\\s${nombre}="([^"]*)"`))?.[1] ?? "";
const desescapar = (s: string) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Lo que el XML timbrado dice del emisor: es lo que vale, y lo que Fissa guarda para el PDF. */
export function datosDelXml(xml: string): DatosDelXml {
  const comprobante = xml.match(/<cfdi:Comprobante\s[^>]*>/)?.[0] ?? "";
  const emisor = xml.match(/<cfdi:Emisor\s[^>]*>/)?.[0] ?? "";
  if (!comprobante || !emisor) throw new ErrorConexionFacturapi("El XML que devolvió FacturAPI no es un CFDI.");
  return {
    emisor: { rfc: atributo(emisor, "Rfc"), nombre: desescapar(atributo(emisor, "Nombre")), regimen: atributo(emisor, "RegimenFiscal") },
    lugarExpedicion: atributo(comprobante, "LugarExpedicion"),
    noCertificado: atributo(comprobante, "NoCertificado"),
    total: Number(atributo(comprobante, "Total")),
  };
}

export type TimbradoFacturapi = { id: string; uuid: string; fecha: Date; total: number; xml: string; datos: DatosDelXml };

/** Timbra una factura, una global o un complemento de pago y trae su XML. */
export async function timbrarEnFacturapi(cfdi: CfdiEntrada | CfdiPago): Promise<TimbradoFacturapi> {
  const modo = modoFacturapi();
  const f = (await (await pedir(modo, "POST", "/invoices", cfdi)).json()) as FacturaFacturapi;
  if (f.livemode !== (modo === "produccion")) {
    throw new ErrorConexionFacturapi(`FacturAPI timbró en ${f.livemode ? "producción" : "pruebas"} pero Fissa está en ${modo}: revisa las llaves.`);
  }
  const xml = await descargarXmlFacturapi(idGuardado(f.id, modo));
  return { id: idGuardado(f.id, modo), uuid: f.uuid, fecha: new Date(f.date), total: f.total, xml, datos: datosDelXml(xml) };
}

export async function descargarXmlFacturapi(guardado: string): Promise<string> {
  const { id, modo } = deIdGuardado(guardado);
  return (await pedir(modo, "GET", `/invoices/${encodeURIComponent(id)}/xml`)).text();
}

export type EstadoCancelacion = "cancelada" | "pendiente" | "rechazada" | "vigente";

function estadoDe(f: FacturaFacturapi): EstadoCancelacion {
  if (f.status === "canceled") return "cancelada";
  if (f.cancellation_status === "pending" || f.cancellation_status === "verifying") return "pendiente";
  if (f.cancellation_status === "rejected" || f.cancellation_status === "expired") return "rechazada";
  return "vigente";
}

/** Pide la cancelación. Con motivo 01 va el folio fiscal de la sustituta. */
export async function cancelarEnFacturapi(guardado: string, motivo: string, sustitucion?: string): Promise<EstadoCancelacion> {
  const { id, modo } = deIdGuardado(guardado);
  const q = new URLSearchParams({ motive: motivo, ...(sustitucion ? { substitution: sustitucion } : {}) });
  return estadoDe((await (await pedir(modo, "DELETE", `/invoices/${encodeURIComponent(id)}?${q}`)).json()) as FacturaFacturapi);
}

/** Cómo va una cancelación pendiente (el receptor la acepta o la rechaza en el portal del SAT). */
export async function estadoCancelacionFacturapi(guardado: string): Promise<EstadoCancelacion> {
  const { id, modo } = deIdGuardado(guardado);
  return estadoDe((await (await pedir(modo, "GET", `/invoices/${encodeURIComponent(id)}`)).json()) as FacturaFacturapi);
}
