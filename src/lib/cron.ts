import { timingSafeEqual } from "node:crypto";

/** Las tareas programadas piden «Authorization: Bearer $CRON_SECRET». */
export function autorizadoCron(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  const llego = request.headers.get("authorization") ?? "";
  const esperado = `Bearer ${secreto}`;
  return Boolean(secreto) && llego.length === esperado.length && timingSafeEqual(Buffer.from(llego), Buffer.from(esperado));
}
