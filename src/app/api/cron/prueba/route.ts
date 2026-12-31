import { autorizadoCron } from "@/lib/cron";
import { db } from "@/lib/db";
import { urlBase } from "@/lib/pacientes/links";
import { enviarAvisosPrueba } from "@/lib/plan-correos";

// Cron diario (9:10 del centro): correos de la prueba gratis a quien le quedan 7 días, a quien hoy es su último día
// y a quien ya le terminó. Cada uno se manda una vez. Pide «Authorization: Bearer $CRON_SECRET».
export async function GET(request: Request) {
  if (!autorizadoCron(request)) return new Response("No autorizado", { status: 401 });
  const r = await enviarAvisosPrueba(db, await urlBase());
  if (r.errores.length) console.error("Correos de la prueba que no salieron:", r.errores);
  return Response.json({ pendientes: r.pendientes, enviados: r.enviados, errores: r.errores.length });
}
