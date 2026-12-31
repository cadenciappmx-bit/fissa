// Un correo, una cuenta: Gmail ignora los puntos y lo que va después de «+» (juan.perez+fissa@gmail.com llega a
// juanperez@gmail.com), así que para saber si un correo ya tiene cuenta se comparan en su forma «clave».
import type { PrismaClient } from "@/generated/prisma/client";

const GMAIL = new Set(["gmail.com", "googlemail.com"]);

/** La forma con la que se compara: minúsculas, sin «+etiqueta» y, en Gmail, sin puntos. */
export function correoClave(correo: string): string {
  const c = correo.trim().toLowerCase();
  const arroba = c.lastIndexOf("@");
  if (arroba < 1) return c;
  let usuario = c.slice(0, arroba).split("+")[0];
  let dominio = c.slice(arroba + 1);
  if (GMAIL.has(dominio)) {
    usuario = usuario.replaceAll(".", "");
    dominio = "gmail.com";
  }
  return `${usuario}@${dominio}`;
}

/** ¿Ya hay una cuenta con este correo o con otra forma del mismo buzón? (La misma regla de correoClave, en SQL.) */
export async function correoYaRegistrado(db: PrismaClient, correo: string): Promise<boolean> {
  const filas = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Usuario"
    WHERE CASE
      WHEN split_part(lower(email), '@', 2) IN ('gmail.com', 'googlemail.com')
        THEN replace(split_part(split_part(lower(email), '@', 1), '+', 1), '.', '') || '@gmail.com'
      ELSE split_part(split_part(lower(email), '@', 1), '+', 1) || '@' || split_part(lower(email), '@', 2)
    END = ${correoClave(correo)}
    LIMIT 1`;
  return filas.length > 0;
}
