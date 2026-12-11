import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

// Correo saliente por SMTP. En local va a Mailpit (docker compose up -d → http://localhost:8025);
// al publicar se pone el proveedor real con las variables SMTP_*.

export type Adjunto = { nombre: string; contenido: Buffer | Uint8Array; tipo: string };

let transporte: Transporter | null = null;

function smtp() {
  transporte ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST || "localhost",
    port: Number(process.env.SMTP_PORT || 1025),
    secure: process.env.SMTP_SEGURO === "si",
    auth: process.env.SMTP_USUARIO ? { user: process.env.SMTP_USUARIO, pass: process.env.SMTP_CONTRASENA } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return transporte;
}

/** ¿Los correos se quedan en la bandeja de prueba local? (para decírselo a quien prueba la app) */
export function correoDePrueba(): boolean {
  return !process.env.SMTP_HOST || process.env.SMTP_HOST === "localhost" || process.env.SMTP_HOST === "127.0.0.1";
}

export async function enviarCorreo(m: { para: string; asunto: string; html: string; texto: string; responderA?: string | null; adjuntos?: Adjunto[] }) {
  await smtp().sendMail({
    from: process.env.CORREO_REMITENTE || "fissa <facturas@fissa.local>",
    to: m.para,
    replyTo: m.responderA ?? undefined,
    subject: m.asunto,
    html: m.html,
    text: m.texto,
    attachments: m.adjuntos?.map((a) => ({ filename: a.nombre, content: Buffer.from(a.contenido), contentType: a.tipo })),
  });
}
