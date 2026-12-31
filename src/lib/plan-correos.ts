import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { correoSencillo, enviarCorreo } from "./correo";
import { avisosPendientes, marcarAviso, textoAviso, type TipoAviso } from "./plan-avisos";

// Envío de los correos de la prueba gratis. Si el correo no sale (SMTP sin configurar o caído) no pasa nada en la
// cuenta: el aviso no se marca y la tarea lo vuelve a intentar al día siguiente mientras siga tocando.

async function mandar(tipo: TipoAviso | "bienvenida", a: { para: string; nombre: string; dias: number; hasta: Date }, base: string) {
  const t = textoAviso(tipo, a);
  const correo = correoSencillo({ saludo: t.saludo, parrafos: t.parrafos, boton: { texto: t.boton.texto, url: `${base}${t.boton.ruta}` }, nota: t.nota });
  await enviarCorreo({ para: a.para, asunto: t.asunto, ...correo });
}

/** Bienvenida al registrarse: cuánto dura la prueba y qué sigue. Nunca frena el registro. */
export async function enviarBienvenida(a: { para: string; nombre: string; hasta: Date }, base: string): Promise<boolean> {
  try {
    await mandar("bienvenida", { ...a, dias: 0 }, base);
    return true;
  } catch (e) {
    console.error("No salió el correo de bienvenida:", e instanceof Error ? e.message : e);
    return false;
  }
}

/** Los recordatorios de hoy (7 días, último día y «terminó»), una sola vez cada uno. */
export async function enviarAvisosPrueba(db: PrismaClient, base: string, ahora = new Date()) {
  const pendientes = await avisosPendientes(db, ahora);
  let enviados = 0;
  const errores: string[] = [];
  for (const p of pendientes) {
    try {
      await mandar(p.tipo, p, base);
      await marcarAviso(db, p.profesionalId, p.clave);
      enviados++;
    } catch (e) {
      errores.push(`${p.tipo}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { pendientes: pendientes.length, enviados, errores };
}
