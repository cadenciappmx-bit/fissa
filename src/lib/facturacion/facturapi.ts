// Cliente de FacturAPI (https://www.facturapi.io/v2). Sin base de datos: lo usa el proveedor y la prueba de contrato.
//
// Modos:
// - «pruebas»: la llave Test de la organización. Las facturas no van al SAT ni tienen validez fiscal.
// - «produccion»: timbrado real. Queda bloqueado mientras FACTURAPI_MODO no diga «produccion» de forma explícita.
//
// Cada comprobante recuerda con qué modo se timbró: en Fissa su id se guarda como «test_<id>» si fue de prueba.
// Así descargarlo o cancelarlo va siempre con la llave correcta, aunque después se cambie de modo.
//
// Organizaciones: con la llave de usuario (FACTURAPI_LLAVE_USUARIO, solo en el servidor) cada profesional tiene su
// propia organización, con su RFC y sus sellos, y Fissa guarda cifradas las llaves de esa organización. Sin llave de
// usuario, todas las cuentas timbran con una sola organización (FACTURAPI_LLAVE_PRUEBAS / _PRODUCCION).
// Formas de las peticiones: especificación oficial https://docs.facturapi.io/redocusaurus/api-es.yaml
import { ErrorTimbrado } from "./revision";
import type { CfdiEntrada, CfdiPago } from "./cfdi";

export type ModoFacturapi = "pruebas" | "produccion";

const BASE = process.env.FACTURAPI_URL ?? "https://www.facturapi.io/v2";
const PREFIJO_PRUEBAS = "test_";

export function modoFacturapi(): ModoFacturapi {
  return process.env.FACTURAPI_MODO === "produccion" ? "produccion" : "pruebas";
}

/** La llave de la organización única (sin llave de usuario). */
export function llaveGlobal(modo: ModoFacturapi): string {
  const v = modo === "produccion" ? process.env.FACTURAPI_LLAVE_PRODUCCION : process.env.FACTURAPI_LLAVE_PRUEBAS;
  if (!v) throw new Error(`Falta la llave de FacturAPI para ${modo} (${modo === "produccion" ? "FACTURAPI_LLAVE_PRODUCCION" : "FACTURAPI_LLAVE_PRUEBAS"}).`);
  if (modo === "produccion" && v.startsWith("sk_test_")) throw new Error("FACTURAPI_LLAVE_PRODUCCION es una llave de prueba.");
  if (modo === "pruebas" && v.startsWith("sk_live_")) throw new Error("FACTURAPI_LLAVE_PRUEBAS es una llave de producción: el modo de pruebas no la usa.");
  return v;
}

/** El id como se guarda en Fissa (con el modo) y como lo conoce FacturAPI. */
/** Marca de las timbradas con la organización propia del profesional; sin ella, con la organización única. */
const PREFIJO_PROPIA = "p_";
export const idGuardado = (id: string, modo: ModoFacturapi, propia = false) =>
  (modo === "pruebas" ? PREFIJO_PRUEBAS : "") + (propia ? PREFIJO_PROPIA : "") + id;
export function deIdGuardado(guardado: string): { id: string; modo: ModoFacturapi; propia: boolean } {
  const modo: ModoFacturapi = guardado.startsWith(PREFIJO_PRUEBAS) ? "pruebas" : "produccion";
  let id = modo === "pruebas" ? guardado.slice(PREFIJO_PRUEBAS.length) : guardado;
  const propia = id.startsWith(PREFIJO_PROPIA);
  if (propia) id = id.slice(PREFIJO_PROPIA.length);
  return { id, modo, propia };
}
export const esDeFacturapiPruebas = (guardado: string | null | undefined) => Boolean(guardado?.startsWith(PREFIJO_PRUEBAS));

/** Error de configuración o de conexión: no es un rechazo del comprobante. */
export class ErrorConexionFacturapi extends Error {}

export function hayLlaveDeUsuario(): boolean {
  return Boolean(process.env.FACTURAPI_LLAVE_USUARIO);
}
function llaveDeUsuario(): string {
  const v = process.env.FACTURAPI_LLAVE_USUARIO;
  if (!v) throw new Error("Falta FACTURAPI_LLAVE_USUARIO para crear y configurar organizaciones.");
  return v;
}

async function pedir(llave: string, metodo: "GET" | "POST" | "PUT" | "DELETE", ruta: string, cuerpo?: unknown): Promise<Response> {
  let res: Response;
  const formulario = cuerpo instanceof FormData;
  try {
    res = await fetch(BASE + ruta, {
      method: metodo,
      headers: { Authorization: `Bearer ${llave}`, ...(cuerpo && !formulario ? { "Content-Type": "application/json" } : {}) },
      body: cuerpo ? (formulario ? cuerpo : JSON.stringify(cuerpo)) : undefined,
      signal: AbortSignal.timeout(45_000),
    });
  } catch (e) {
    throw new ErrorConexionFacturapi(`Sin conexión con el servicio de timbrado: ${e instanceof Error ? e.message : e}`);
  }
  if (res.ok) return res;
  const texto = await res.text();
  let mensaje = texto;
  try {
    mensaje = (JSON.parse(texto) as { message?: string }).message ?? texto;
  } catch {}
  if (res.status === 401 || res.status === 403) throw new ErrorConexionFacturapi(`El servicio de timbrado no aceptó la llave (${res.status}): ${mensaje}`);
  if (res.status >= 500 || res.status === 429) throw new ErrorConexionFacturapi(`El servicio de timbrado no respondió bien (${res.status}): ${mensaje}`);
  // 400, 404, 409…: FacturAPI o el SAT rechazaron el comprobante. Sus mensajes ya vienen en español.
  throw new ErrorTimbrado("proveedor", mensaje.trim() || `El servicio de timbrado respondió ${res.status}.`);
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
  if (!comprobante || !emisor) throw new ErrorConexionFacturapi("El XML que devolvió el servicio de timbrado no es un CFDI.");
  return {
    emisor: { rfc: atributo(emisor, "Rfc"), nombre: desescapar(atributo(emisor, "Nombre")), regimen: atributo(emisor, "RegimenFiscal") },
    lugarExpedicion: atributo(comprobante, "LugarExpedicion"),
    noCertificado: atributo(comprobante, "NoCertificado"),
    total: Number(atributo(comprobante, "Total")),
  };
}

export type TimbradoFacturapi = { id: string; uuid: string; fecha: Date; total: number; xml: string; datos: DatosDelXml };

/**
 * Timbra una factura, una global o un complemento de pago y trae su XML.
 * `llave`: la de la organización del profesional en el modo actual; sin ella, la de la organización única.
 */
export async function timbrarEnFacturapi(cfdi: CfdiEntrada | CfdiPago, llave?: string): Promise<TimbradoFacturapi> {
  const modo = modoFacturapi();
  const k = llave ?? llaveGlobal(modo);
  const f = (await (await pedir(k, "POST", "/invoices", cfdi)).json()) as FacturaFacturapi;
  if (f.livemode !== (modo === "produccion")) {
    throw new ErrorConexionFacturapi(`El servicio de timbrado timbró en ${f.livemode ? "producción" : "pruebas"} pero Fissa está en ${modo}: revisa las llaves.`);
  }
  const guardado = idGuardado(f.id, modo, llave !== undefined);
  const xml = await descargarXmlFacturapi(guardado, k);
  return { id: guardado, uuid: f.uuid, fecha: new Date(f.date), total: f.total, xml, datos: datosDelXml(xml) };
}

/** `llave`: la de la organización en el modo en que se timbró (lo dice el id guardado). */
export async function descargarXmlFacturapi(guardado: string, llave?: string): Promise<string> {
  const { id, modo } = deIdGuardado(guardado);
  return (await pedir(llave ?? llaveGlobal(modo), "GET", `/invoices/${encodeURIComponent(id)}/xml`)).text();
}

export type EstadoCancelacion = "cancelada" | "pendiente" | "rechazada" | "vigente";

function estadoDe(f: FacturaFacturapi): EstadoCancelacion {
  if (f.status === "canceled") return "cancelada";
  if (f.cancellation_status === "pending" || f.cancellation_status === "verifying") return "pendiente";
  if (f.cancellation_status === "rejected" || f.cancellation_status === "expired") return "rechazada";
  return "vigente";
}

/** Pide la cancelación. Con motivo 01 va el folio fiscal de la sustituta. */
export async function cancelarEnFacturapi(guardado: string, motivo: string, sustitucion?: string, llave?: string): Promise<EstadoCancelacion> {
  const { id, modo } = deIdGuardado(guardado);
  const q = new URLSearchParams({ motive: motivo, ...(sustitucion ? { substitution: sustitucion } : {}) });
  return estadoDe((await (await pedir(llave ?? llaveGlobal(modo), "DELETE", `/invoices/${encodeURIComponent(id)}?${q}`)).json()) as FacturaFacturapi);
}

/** Cómo va una cancelación pendiente (el receptor la acepta o la rechaza en el portal del SAT). */
export async function estadoCancelacionFacturapi(guardado: string, llave?: string): Promise<EstadoCancelacion> {
  const { id, modo } = deIdGuardado(guardado);
  return estadoDe((await (await pedir(llave ?? llaveGlobal(modo), "GET", `/invoices/${encodeURIComponent(id)}`)).json()) as FacturaFacturapi);
}

// ── Organizaciones (llave de usuario) ──

type OrganizacionFacturapi = {
  id: string;
  is_production_ready?: boolean;
  pending_steps?: { type: "legal" | "logo" | "certificate" | "manifiesto"; description: string }[];
  legal?: { tax_id?: string; legal_name?: string; tax_system?: string };
  certificate?: { has_certificate?: boolean; expires_at?: string; serial_number?: string };
};

/** Lo que Fissa guarda del estado de una organización (sin datos sensibles). */
export type EstadoOrganizacion = {
  listaParaProduccion: boolean;
  /** Pasos que faltan para timbrar en producción, sin el logo (Fissa hace su propio PDF). */
  pendientes: ("legal" | "certificate" | "manifiesto")[];
  rfc: string | null;
  sello: { vence: string; serie: string } | null;
};

function estadoDeOrganizacion(o: OrganizacionFacturapi): EstadoOrganizacion {
  const pendientes = (o.pending_steps ?? []).map((p) => p.type).filter((t): t is EstadoOrganizacion["pendientes"][number] => t !== "logo");
  return {
    listaParaProduccion: Boolean(o.is_production_ready),
    pendientes,
    rfc: o.legal?.tax_id || null,
    sello: o.certificate?.has_certificate && o.certificate.expires_at ? { vence: o.certificate.expires_at, serie: o.certificate.serial_number ?? "" } : null,
  };
}

/** Crea la organización de un profesional. El nombre es solo para reconocerla en el panel de FacturAPI. */
export async function crearOrganizacionFacturapi(nombre: string): Promise<string> {
  const o = (await (await pedir(llaveDeUsuario(), "POST", "/organizations", { name: nombre.slice(0, 100) })).json()) as OrganizacionFacturapi;
  return o.id;
}

/** La llave Test de una organización (FacturAPI la devuelve como texto JSON). */
export async function llavePruebasDeOrganizacion(organizacionId: string): Promise<string> {
  return (await (await pedir(llaveDeUsuario(), "GET", `/organizations/${encodeURIComponent(organizacionId)}/apikeys/test`)).json()) as string;
}

/** Crea una llave Live nueva para la organización (no invalida las anteriores). Solo al pasar a producción. */
export async function crearLlaveProduccion(organizacionId: string): Promise<string> {
  return (await (await pedir(llaveDeUsuario(), "PUT", `/organizations/${encodeURIComponent(organizacionId)}/apikeys/live`)).json()) as string;
}

/** Datos fiscales del emisor. El RFC no va aquí: FacturAPI lo toma del sello digital. */
export async function datosFiscalesFacturapi(
  organizacionId: string,
  d: { nombreComercial: string; razonSocial: string; regimenFiscal: string; codigoPostal: string },
): Promise<EstadoOrganizacion> {
  const o = (await (
    await pedir(llaveDeUsuario(), "PUT", `/organizations/${encodeURIComponent(organizacionId)}/legal`, {
      name: d.nombreComercial,
      legal_name: d.razonSocial,
      tax_system: d.regimenFiscal,
      address: { zip: d.codigoPostal },
    })
  ).json()) as OrganizacionFacturapi;
  return estadoDeOrganizacion(o);
}

/** Sube el sello digital (CSD) directo a FacturAPI. Fissa no lo guarda. */
export async function subirSelloFacturapi(organizacionId: string, s: { cer: Buffer; key: Buffer; contrasena: string }): Promise<EstadoOrganizacion> {
  const f = new FormData();
  f.append("cer", new Blob([new Uint8Array(s.cer)]), "sello.cer");
  f.append("key", new Blob([new Uint8Array(s.key)]), "sello.key");
  f.append("password", s.contrasena);
  const o = (await (await pedir(llaveDeUsuario(), "PUT", `/organizations/${encodeURIComponent(organizacionId)}/certificate`, f)).json()) as OrganizacionFacturapi;
  return estadoDeOrganizacion(o);
}

/** Cómo va la organización: con la llave de usuario si es de un profesional; si no, la organización única. */
export async function estadoOrganizacionFacturapi(organizacionId: string | null): Promise<EstadoOrganizacion> {
  const o = organizacionId
    ? ((await (await pedir(llaveDeUsuario(), "GET", `/organizations/${encodeURIComponent(organizacionId)}`)).json()) as OrganizacionFacturapi)
    : ((await (await pedir(llaveGlobal(modoFacturapi()), "GET", "/organizations/me")).json()) as OrganizacionFacturapi);
  return estadoDeOrganizacion(o);
}

/** El sitio de FacturAPI donde el profesional firma la carta manifiesto con su e.firma (Fissa no la toca). */
export const URL_CARTA_MANIFIESTO = "https://www.facturapi.io/manifiesto";
