import "server-only";
import { correoDePrueba, enviarCorreo } from "@/lib/correo";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import { descifrar } from "@/lib/cifrado";
import { hashToken, nuevoToken, urlBase } from "@/lib/pacientes/links";
import { comprobanteDeFactura, type FacturaConRenglones } from "./comprobante";
import { pdfFactura } from "./pdf";
import { proveedorFacturacion } from "./proveedor";
import { leerTimbre } from "./xml";

// Entregar la factura timbrada: PDF y XML, link de descarga para el paciente, correo y WhatsApp.

/** Cuánto dura el link de descarga que se le manda al paciente; se puede renovar desde la factura. */
export const VIGENCIA_DESCARGA_DIAS = 90;

type FacturaParaEntregar = FacturaConRenglones & { profesional: { facturapiOrgId: string | null; noCertificado: string | null } };

export const incluirParaEntregar = { renglones: true, profesional: { select: { facturapiOrgId: true, noCertificado: true } } } as const;

/** Las facturas del simulador llevan la marca «PRUEBA · SIN VALIDEZ FISCAL» aunque después se conecte FacturAPI. */
export const esDePrueba = (f: { facturapiId: string | null }) => Boolean(f.facturapiId?.startsWith("sim_"));

export function nombreArchivo(f: { serie: string | null; folio: number | null; receptorRfc: string | null }, extension: "pdf" | "xml") {
  return `Factura_${f.serie}-${f.folio}_${f.receptorRfc}.${extension}`;
}

export async function xmlDeFactura(f: FacturaParaEntregar): Promise<string> {
  if (!f.facturapiId || !f.profesional.facturapiOrgId) throw new Error("La factura no está timbrada");
  return proveedorFacturacion().descargarXml(f.profesional.facturapiOrgId, f.facturapiId);
}

export async function pdfDeFactura(f: FacturaParaEntregar, xml?: string): Promise<Uint8Array> {
  const timbre = leerTimbre(xml ?? (await xmlDeFactura(f)));
  return pdfFactura(comprobanteDeFactura(f, f.profesional.noCertificado), timbre, { simulado: esDePrueba(f) });
}

export function respuestaArchivo(contenido: string | Uint8Array, nombre: string, tipo: string, descargar = true) {
  const cuerpo = typeof contenido === "string" ? contenido : Buffer.from(contenido);
  return new Response(cuerpo, {
    headers: {
      "Content-Type": tipo,
      "Content-Disposition": `${descargar ? "attachment" : "inline"}; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

// ── Link de descarga para el paciente: token de 256 bits; en la base queda su hash y una copia cifrada.

export async function enlaceDescarga(facturaId: string, { renovar = false } = {}): Promise<{ url: string; vence: Date }> {
  const f = await db.factura.findUniqueOrThrow({ where: { id: facturaId }, select: { descargaCifrado: true, descargaVence: true } });
  const base = await urlBase();
  if (!renovar && f.descargaCifrado && f.descargaVence && f.descargaVence > new Date()) {
    return { url: `${base}/f/${descifrar(f.descargaCifrado)}`, vence: f.descargaVence };
  }
  const { token, hash, cifrado } = nuevoToken();
  const vence = new Date(Date.now() + VIGENCIA_DESCARGA_DIAS * 86_400_000);
  await db.factura.update({ where: { id: facturaId }, data: { descargaToken: hash, descargaCifrado: cifrado, descargaVence: vence } });
  return { url: `${base}/f/${token}`, vence };
}

/** Busca la factura de un link de descarga. */
export async function buscarDescarga(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return { estado: "no-existe" as const, factura: null };
  const factura = await db.factura.findUnique({
    where: { descargaToken: hashToken(token) },
    include: { ...incluirParaEntregar, profesional: { select: { nombre: true, facturapiOrgId: true, noCertificado: true } } },
  });
  if (!factura || (factura.estado !== "TIMBRADA" && factura.estado !== "CANCELADA")) return { estado: "no-existe" as const, factura: null };
  if (!factura.descargaVence || factura.descargaVence <= new Date()) return { estado: "vencido" as const, factura };
  return { estado: "vigente" as const, factura };
}

// ── WhatsApp y correo

const primerNombre = (nombre: string) => {
  const n = nombre.trim().split(/\s+/)[0] ?? "";
  return n.charAt(0) + n.slice(1).toLowerCase();
};

/** Mensaje para WhatsApp: lo manda el propio profesional desde su teléfono (wa.me, sin API de Meta). */
export function whatsappFactura(d: { telefono: string | null; nombre: string; folio: string; total: number | string; url: string }) {
  const texto =
    `Hola ${primerNombre(d.nombre)}, aquí está tu factura ${d.folio} por ${pesos(Number(d.total))}. ` +
    `Puedes descargar el PDF y el XML en este link: ${d.url}`;
  return `https://wa.me/${d.telefono ? `52${d.telefono}` : ""}?text=${encodeURIComponent(texto)}`;
}

const html = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function correoFactura(d: { paciente: string; profesional: string; folio: string; total: string; url: string; vence: Date; prueba: boolean }) {
  const asunto = `Tu factura ${d.folio} de ${d.profesional}`;
  const prueba = d.prueba ? "Es una factura de prueba: no tiene validez fiscal." : "";
  const texto = [
    `Hola ${d.paciente},`,
    "",
    `${d.profesional} te manda tu factura ${d.folio} por ${d.total}. Van adjuntos el PDF y el XML; guarda los dos.`,
    `También puedes descargarlos aquí hasta el ${fechaCorta(d.vence)}: ${d.url}`,
    prueba,
    "",
    "Factura hecha con fissa",
  ].join("\n");
  const cuerpo = `<!doctype html><html lang="es"><body style="margin:0;background:#F4F7F5;font-family:Inter,Arial,sans-serif;color:#15201C">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F7F5;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:1px solid #DCE5E1;border-radius:16px;padding:28px">
<tr><td style="font-size:16px;line-height:1.5">
<p style="margin:0 0 12px">Hola ${html(d.paciente)},</p>
<p style="margin:0 0 20px">${html(d.profesional)} te manda tu factura <strong>${html(d.folio)}</strong> por <strong>${html(d.total)}</strong>. Van adjuntos el PDF y el XML; guarda los dos.</p>
<p style="margin:0 0 20px"><a href="${html(d.url)}" style="display:inline-block;background:#0B6E5B;color:#FFFFFF;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">Ver y descargar tu factura</a></p>
<p style="margin:0;color:#5B6661;font-size:14px">El link funciona hasta el ${html(fechaCorta(d.vence))}.</p>
${prueba ? `<p style="margin:16px 0 0;padding:10px 12px;background:#FDF3DE;border-radius:10px;font-size:14px">${prueba}</p>` : ""}
</td></tr></table>
<p style="margin:16px 0 0;color:#5B6661;font-size:13px">Factura hecha con <strong style="color:#15201C">fi<span style="color:#0B6E5B">ss</span>a</strong></p>
</td></tr></table></body></html>`;
  return { asunto, texto, html: cuerpo };
}

export type ResultadoCorreo = { ok: true; para: string } | { ok: false; error: string };

/** Manda la factura por correo con el PDF y el XML adjuntos y deja constancia en la factura. */
export async function enviarFacturaPorCorreo(facturaId: string, para: string): Promise<ResultadoCorreo> {
  const f = await db.factura.findUniqueOrThrow({
    where: { id: facturaId },
    include: {
      ...incluirParaEntregar,
      profesional: { select: { nombre: true, facturapiOrgId: true, noCertificado: true, usuarios: { where: { rol: "DUENO", activo: true }, select: { email: true }, take: 1 } } },
    },
  });
  if (f.estado !== "TIMBRADA") return { ok: false, error: "Solo se mandan facturas timbradas." };
  try {
    const xml = await xmlDeFactura(f);
    const pdf = await pdfDeFactura(f, xml);
    const { url, vence } = await enlaceDescarga(f.id);
    const folio = `${f.serie}-${f.folio}`;
    const m = correoFactura({
      paciente: primerNombre(f.receptorNombre ?? ""),
      profesional: f.profesional.nombre,
      folio,
      total: pesos(f.total),
      url,
      vence,
      prueba: esDePrueba(f),
    });
    await enviarCorreo({
      para,
      ...m,
      responderA: f.profesional.usuarios[0]?.email,
      adjuntos: [
        { nombre: nombreArchivo(f, "pdf"), contenido: pdf, tipo: "application/pdf" },
        { nombre: nombreArchivo(f, "xml"), contenido: Buffer.from(xml, "utf8"), tipo: "application/xml" },
      ],
    });
    await db.factura.update({ where: { id: f.id }, data: { correoEnviadoA: para, correoEnviado: new Date(), correoError: null } });
    return { ok: true, para };
  } catch (e) {
    console.error("No se pudo mandar la factura por correo", e);
    const error = correoDePrueba()
      ? "No se pudo mandar el correo. En tu computadora, revisa que Mailpit esté prendido (docker compose up -d)."
      : "No se pudo mandar el correo. Intenta de nuevo en unos minutos.";
    await db.factura.update({ where: { id: f.id }, data: { correoError: error } });
    return { ok: false, error };
  }
}
