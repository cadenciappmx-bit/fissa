"use server";

import { z } from "zod";
import { requerirUsuario } from "@/lib/auth";
import { correoDePrueba, correoSencillo, enviarCorreo } from "@/lib/correo";
import { urlBase } from "@/lib/pacientes/links";

export type EstadoPruebaCorreo = { ok?: string; error?: string };

const esquema = z.object({ para: z.string().trim().toLowerCase().email("Escribe un correo válido.") });

/** Manda un correo de prueba para saber si el servidor de correo (SMTP) quedó bien. Solo administración. */
export async function probarCorreo(_: EstadoPruebaCorreo, form: FormData): Promise<EstadoPruebaCorreo> {
  await requerirUsuario("administracion");
  const d = esquema.safeParse(Object.fromEntries(form));
  if (!d.success) return { error: d.error.issues[0]?.message };
  const base = await urlBase().catch(() => null);
  const correo = correoSencillo({
    saludo: "Hola,",
    parrafos: ["Este es un correo de prueba de fissa. Si lo lees, los correos de bienvenida, recordatorios de la prueba, pagos y facturas ya salen bien."],
    boton: base ? { texto: "Abrir fissa", url: base } : undefined,
  });
  try {
    await enviarCorreo({ para: d.data.para, asunto: "Correo de prueba de fissa", ...correo });
  } catch (e) {
    const motivo = e instanceof Error ? e.message : String(e);
    return {
      error: correoDePrueba()
        ? `No salió: falta configurar el correo (SMTP_HOST y las demás variables en Vercel). Detalle: ${motivo}`
        : `No salió. Revisa el usuario, la contraseña y el puerto del correo. Detalle: ${motivo}`,
    };
  }
  return {
    ok: correoDePrueba()
      ? `Se mandó a la bandeja local de prueba (Mailpit), no a ${d.data.para}: falta configurar el correo real.`
      : `Listo: se mandó a ${d.data.para}. Revisa también la carpeta de spam.`,
  };
}
