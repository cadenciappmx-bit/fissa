import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { cifrar, descifrar } from "@/lib/cifrado";
import { db } from "@/lib/db";
import { fechaCorta } from "@/lib/fechas";

// Links para que el paciente llene sus datos: token de 256 bits, con vencimiento y de un solo uso.
// En la base solo queda el hash del token (para buscarlo) y el token cifrado (para volver a compartirlo).

export const VIGENCIAS = [
  { dias: 1, texto: "1 día" },
  { dias: 3, texto: "3 días" },
  { dias: 7, texto: "7 días" },
  { dias: 30, texto: "30 días" },
] as const;
export const VIGENCIA_PREDETERMINADA = 7;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function nuevoToken() {
  const token = randomBytes(32).toString("base64url"); // 43 caracteres
  return { token, hash: hashToken(token), cifrado: cifrar(token) };
}

/**
 * Crea el link y vence los anteriores del mismo paciente: solo hay un link vigente por paciente.
 * Con `facturaId`, al confirmar sus datos se timbra esa factura.
 */
export async function crearLinkPaciente(profesionalId: string, pacienteId: string, dias: number, facturaId?: string) {
  const { hash, cifrado } = nuevoToken();
  await db.$transaction([
    db.linkPaciente.updateMany({ where: { pacienteId, estado: "PENDIENTE" }, data: { estado: "VENCIDO" } }),
    db.linkPaciente.create({
      data: {
        token: hash,
        tokenCifrado: cifrado,
        profesionalId,
        pacienteId,
        facturaId: facturaId ?? null,
        vence: new Date(Date.now() + dias * 86_400_000),
      },
    }),
  ]);
}

/**
 * Dirección pública de la app, para los links que van por correo. Al publicar sale de APP_URL; sin ella, de la
 * petición, pero en producción solo si es localhost: el «host» lo puede falsear quien hace la petición y así un link
 * de recuperación de contraseña apuntaría a otro sitio.
 */
export async function urlBase(): Promise<string> {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  if (process.env.NODE_ENV === "production" && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) {
    throw new Error("Falta APP_URL: al publicar, los links de los correos se arman con ella.");
  }
  const protocolo = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocolo}://${host}`;
}

export async function urlDelLink(tokenCifrado: string): Promise<string> {
  return `${await urlBase()}/datos/${descifrar(tokenCifrado)}`;
}

export type EstadoDelLink = "vigente" | "usado" | "vencido" | "no-existe";

/** Busca el link por su token y dice si todavía se puede usar. */
export async function buscarLink(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return { estado: "no-existe" as const, link: null };
  const link = await db.linkPaciente.findUnique({
    where: { token: hashToken(token) },
    include: {
      profesional: { select: { nombre: true, profesion: true } },
      paciente: true,
    },
  });
  if (!link) return { estado: "no-existe" as const, link: null };
  const estado: EstadoDelLink =
    link.estado === "COMPLETADO" ? "usado" : link.estado === "VENCIDO" || link.vence <= new Date() ? "vencido" : "vigente";
  return { estado, link };
}

/** Mensaje para WhatsApp: lo manda el propio profesional desde su teléfono (wa.me, sin API de Meta). */
export function enlaceWhatsApp({ telefono, nombre, url, vence }: { telefono: string | null; nombre: string; url: string; vence: Date }) {
  const primerNombre = nombre.split(" ")[0];
  const nombreBonito = primerNombre.charAt(0) + primerNombre.slice(1).toLowerCase();
  const texto =
    `Hola ${nombreBonito}, para hacer tu factura necesito tus datos fiscales. ` +
    `Puedes subir tu constancia de situación fiscal o escribirlos aquí: ${url} ` +
    `(el link vence el ${fechaCorta(vence)}).`;
  return `https://wa.me/${telefono ? `52${telefono}` : ""}?text=${encodeURIComponent(texto)}`;
}
