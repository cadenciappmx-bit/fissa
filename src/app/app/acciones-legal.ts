"use server";

import { refresh } from "next/cache";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { VERSION_LEGAL } from "@/lib/legal";

/** El usuario acepta la versión vigente del aviso de privacidad y los términos de uso. */
export async function aceptarLegal(): Promise<void> {
  const { usuario } = await requerirProfesional();
  await db.usuario.update({ where: { id: usuario.id }, data: { versionLegal: VERSION_LEGAL, aceptoLegal: new Date() } });
  refresh();
}
