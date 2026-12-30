"use server";
// El servicio de Issa dentro de Fissa. Corre en el servidor con la sesión del usuario: revisa permisos y cuenta
// en cada pregunta, no usa modelo de IA, no manda la pregunta a terceros y no la guarda.
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISOS, puede, type Permiso } from "@/lib/permisos";
import { ultimosMeses } from "@/lib/meses";
import { datosDelTablero } from "@/lib/tablero";
import { documentoDeConocimiento, facturadoDelMes } from "./datos";
import { responderIssa, type RespuestaIssa } from "./respuestas";

export async function preguntarIssa(entrada: { pregunta: string; ruta: string }): Promise<RespuestaIssa> {
  const { usuario, profesional } = await requerirProfesional();
  const pregunta = typeof entrada?.pregunta === "string" ? entrada.pregunta : "";
  const ruta = typeof entrada?.ruta === "string" && /^\/app(\/[\w/-]*)?$/.test(entrada.ruta) ? entrada.ruta : "/app";
  const permisos = (Object.keys(PERMISOS) as Permiso[]).filter((p) => puede(usuario.rol, p));
  const ahora = new Date();
  return responderIssa(
    pregunta,
    ruta,
    {
      permisos,
      ahora,
      meses: ultimosMeses,
      // Cada consulta se limita a la cuenta del usuario (profesionalId de la sesión).
      facturadoDelMes: (mes) => facturadoDelMes(db, profesional.id, mes),
      porCobrar: async () => (await datosDelTablero(profesional.id, ahora, 2)).porCobrar,
    },
    await documentoDeConocimiento(),
  );
}
