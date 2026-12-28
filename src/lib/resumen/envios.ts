import "server-only";
import { zipSync } from "fflate";
import { correoDePrueba, enviarCorreo } from "@/lib/correo";
import { descifrar } from "@/lib/cifrado";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import { esDePrueba, incluirParaEntregar, nombreArchivo, pdfDeFactura, xmlDeFactura } from "@/lib/facturacion/entregar";
import { hashToken, nuevoToken, urlBase } from "@/lib/pacientes/links";
import { deduciblesDePaciente } from "./datos";
import { pdfDeducibles } from "./pdf-deducibles";

// Compartir con el paciente la lista anual de sus facturas deducibles: link con vencimiento, PDF, ZIP y correo.

export const VIGENCIA_DEDUCIBLES_DIAS = 120;

/** El link del paciente para un año. Reusa el vigente salvo que se pida renovarlo. */
export async function enlaceDeducibles(profesionalId: string, pacienteId: string, anio: number, { renovar = false } = {}): Promise<{ url: string; vence: Date }> {
  const base = await urlBase();
  const actual = await db.envioDeducibles.findUnique({ where: { pacienteId_anio: { pacienteId, anio } } });
  if (actual && actual.profesionalId !== profesionalId) throw new Error("Paciente de otra cuenta");
  if (actual && !renovar && actual.vence > new Date()) return { url: `${base}/d/${descifrar(actual.cifrado)}`, vence: actual.vence };
  const { token, hash, cifrado } = nuevoToken();
  const vence = new Date(Date.now() + VIGENCIA_DEDUCIBLES_DIAS * 86_400_000);
  await db.envioDeducibles.upsert({
    where: { pacienteId_anio: { pacienteId, anio } },
    create: { profesionalId, pacienteId, anio, token: hash, cifrado, vence },
    update: { token: hash, cifrado, vence },
  });
  return { url: `${base}/d/${token}`, vence };
}

/** Busca el envío de un link de paciente. */
export async function buscarEnvioDeducibles(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return { estado: "no-existe" as const, envio: null };
  const envio = await db.envioDeducibles.findUnique({
    where: { token: hashToken(token) },
    include: { paciente: { select: { id: true, nombre: true, rfc: true } }, profesional: { select: { id: true, nombre: true, rfc: true, razonSocial: true } } },
  });
  if (!envio) return { estado: "no-existe" as const, envio: null };
  if (envio.vence <= new Date()) return { estado: "vencido" as const, envio };
  return { estado: "vigente" as const, envio };
}

type Envio = NonNullable<Awaited<ReturnType<typeof buscarEnvioDeducibles>>["envio"]>;

/** Facturas (con lo necesario para el PDF y el XML) que entran en la lista: todas menos las de otro uso. */
async function facturasDeLaLista(profesionalId: string, pacienteId: string, anio: number) {
  const { lista, totales } = await deduciblesDePaciente(db, profesionalId, pacienteId, anio);
  const deUso = lista.filter((d) => d.estado !== "OTRO_USO");
  const facturas = await db.factura.findMany({
    where: { id: { in: deUso.map((d) => d.facturaId) }, profesionalId },
    include: incluirParaEntregar,
    orderBy: [{ serie: "asc" }, { folio: "asc" }],
  });
  return { lista: deUso, totales, facturas };
}

export async function pdfDeEnvio(e: Pick<Envio, "anio" | "pacienteId" | "profesionalId" | "paciente" | "profesional">) {
  const { lista, totales, facturas } = await facturasDeLaLista(e.profesionalId, e.pacienteId, e.anio);
  return pdfDeducibles({
    anio: e.anio,
    profesional: { nombre: e.profesional.razonSocial ?? e.profesional.nombre, rfc: e.profesional.rfc },
    paciente: { nombre: facturas.at(-1)?.receptorNombre ?? e.paciente.nombre, rfc: facturas.at(-1)?.receptorRfc ?? e.paciente.rfc },
    lista,
    totales,
    prueba: facturas.some(esDePrueba),
  });
}

/** ZIP con el resumen en PDF y el PDF y XML de cada factura. */
export async function zipDeEnvio(e: Pick<Envio, "anio" | "pacienteId" | "profesionalId" | "paciente" | "profesional">) {
  const { facturas } = await facturasDeLaLista(e.profesionalId, e.pacienteId, e.anio);
  const archivos: Record<string, Uint8Array> = { [`deducibles-${e.anio}.pdf`]: await pdfDeEnvio(e) };
  for (const f of facturas) {
    const xml = await xmlDeFactura(f);
    archivos[`xml/${nombreArchivo(f, "xml")}`] = new TextEncoder().encode(xml);
    archivos[`pdf/${nombreArchivo(f, "pdf")}`] = await pdfDeFactura(f, xml);
  }
  return zipSync(archivos);
}

const primerNombre = (nombre: string) => {
  const n = nombre.trim().split(/\s+/)[0] ?? "";
  return n.charAt(0) + n.slice(1).toLowerCase();
};
const html = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function whatsappDeducibles(d: { telefono: string | null; nombre: string; anio: number; profesional: string; url: string }) {
  const texto =
    `Hola ${primerNombre(d.nombre)}, para tu declaración anual aquí están tus facturas deducibles de ${d.anio} con ${d.profesional}. ` +
    `Puedes descargar el resumen y todos los archivos en este link: ${d.url}`;
  return `https://wa.me/${d.telefono ? `52${d.telefono}` : ""}?text=${encodeURIComponent(texto)}`;
}

export type ResultadoEnvio = { ok: true; para: string } | { ok: false; error: string };

/** Manda al paciente el resumen en PDF y el link para descargar todo. */
export async function enviarDeduciblesPorCorreo(profesionalId: string, pacienteId: string, anio: number, para: string): Promise<ResultadoEnvio> {
  const paciente = await db.paciente.findFirst({ where: { id: pacienteId, profesionalId }, select: { id: true, nombre: true, rfc: true } });
  if (!paciente) return { ok: false, error: "No encontramos a ese paciente." };
  const profesional = await db.profesional.findUniqueOrThrow({
    where: { id: profesionalId },
    select: { id: true, nombre: true, rfc: true, razonSocial: true, usuarios: { where: { rol: "DUENO", activo: true }, select: { email: true }, take: 1 } },
  });
  const { lista, totales } = await deduciblesDePaciente(db, profesionalId, pacienteId, anio);
  if (!lista.some((d) => d.estado !== "OTRO_USO")) return { ok: false, error: `No tiene facturas pedidas para deducir en ${anio}.` };
  try {
    const { url, vence } = await enlaceDeducibles(profesionalId, pacienteId, anio);
    const pdf = await pdfDeEnvio({ anio, pacienteId, profesionalId, paciente, profesional });
    const nombre = primerNombre(paciente.nombre);
    const asunto = `Tus facturas deducibles de ${anio} con ${profesional.nombre}`;
    const texto = [
      `Hola ${nombre},`,
      "",
      `Para tu declaración anual, ${profesional.nombre} te manda la lista de tus facturas de ${anio}.`,
      `Deducible: ${pesos(totales.deducible)}.${totales.revisar ? ` Por revisar: ${pesos(totales.revisar)}.` : ""}${totales.noDeducible ? ` No deducible (efectivo u otro motivo): ${pesos(totales.noDeducible)}.` : ""}`,
      "Va adjunto el resumen en PDF. Descarga el PDF y el XML de cada factura aquí hasta el " + fechaCorta(vence) + ": " + url,
      "",
      "Hecho con fissa",
    ].join("\n");
    const cuerpo = `<!doctype html><html lang="es"><body style="margin:0;background:#F4F7F5;font-family:Inter,Arial,sans-serif;color:#15201C">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F7F5;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:1px solid #DCE5E1;border-radius:16px;padding:28px">
<tr><td style="font-size:16px;line-height:1.5">
<p style="margin:0 0 12px">Hola ${html(nombre)},</p>
<p style="margin:0 0 12px">Para tu declaración anual, ${html(profesional.nombre)} te manda la lista de tus facturas de ${anio}.</p>
<p style="margin:0 0 20px;font-size:22px;font-weight:700;color:#0B6E5B">${html(pesos(totales.deducible))} <span style="font-size:14px;font-weight:400;color:#5B6661">deducible</span></p>
<p style="margin:0 0 20px"><a href="${html(url)}" style="display:inline-block;background:#0B6E5B;color:#FFFFFF;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">Ver y descargar mis facturas</a></p>
<p style="margin:0;color:#5B6661;font-size:14px">Va adjunto el resumen en PDF. El link funciona hasta el ${html(fechaCorta(vence))}.</p>
</td></tr></table>
<p style="margin:16px 0 0;color:#5B6661;font-size:13px">Hecho con <strong style="color:#15201C">fi<span style="color:#0B6E5B">ss</span>a</strong></p>
</td></tr></table></body></html>`;
    await enviarCorreo({
      para,
      asunto,
      texto,
      html: cuerpo,
      responderA: profesional.usuarios[0]?.email,
      adjuntos: [{ nombre: `deducibles-${anio}.pdf`, contenido: pdf, tipo: "application/pdf" }],
    });
    await db.envioDeducibles.update({ where: { pacienteId_anio: { pacienteId, anio } }, data: { correoEnviadoA: para, correoEnviado: new Date() } });
    return { ok: true, para };
  } catch (e) {
    console.error("No se pudieron mandar los deducibles por correo", e);
    return { ok: false, error: correoDePrueba() ? "No se pudo mandar el correo. Revisa que Mailpit esté prendido." : "No se pudo mandar el correo. Intenta de nuevo en unos minutos." };
  }
}
