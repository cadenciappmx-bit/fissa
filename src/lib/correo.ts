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

const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Correo sencillo con la marca: saludo, párrafos, un botón opcional y una nota al pie. Devuelve html y texto. */
export function correoSencillo(c: { saludo: string; parrafos: string[]; boton?: { texto: string; url: string }; nota?: string }) {
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#F4F7F5;font-family:Inter,Arial,sans-serif;color:#15201C">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F7F5;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:1px solid #DCE5E1;border-radius:16px;padding:28px">
<tr><td style="font-size:16px;line-height:1.5">
<p style="margin:0 0 12px">${escapar(c.saludo)}</p>
${c.parrafos.map((p) => `<p style="margin:0 0 12px;white-space:pre-line">${escapar(p)}</p>`).join("\n")}
${c.boton ? `<p style="margin:8px 0 20px"><a href="${escapar(c.boton.url)}" style="display:inline-block;background:#0B6E5B;color:#FFFFFF;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">${escapar(c.boton.texto)}</a></p>` : ""}
${c.nota ? `<p style="margin:0;color:#5B6661;font-size:14px">${escapar(c.nota)}</p>` : ""}
</td></tr></table>
<p style="margin:16px 0 0;color:#5B6661;font-size:13px">Hecho con <strong style="color:#15201C">fi<span style="color:#0B6E5B">ss</span>a</strong></p>
</td></tr></table></body></html>`;
  const texto = [c.saludo, "", ...c.parrafos.flatMap((p) => [p, ""]), ...(c.boton ? [`${c.boton.texto}: ${c.boton.url}`, ""] : []), ...(c.nota ? [c.nota, ""] : []), "Hecho con fissa"].join("\n");
  return { html, texto };
}
