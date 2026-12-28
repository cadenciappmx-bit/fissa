import { autorizadoCron } from "@/lib/cron";
import { generarGlobalesPendientes } from "@/lib/facturacion/global";

// Cron diario (por ejemplo, a las 00:30 hora del centro): arma y timbra las facturas globales de los periodos
// que cerraron, incluidas las que fallaron antes. Pide «Authorization: Bearer $CRON_SECRET».
export async function GET(request: Request) {
  if (!autorizadoCron(request)) return new Response("No autorizado", { status: 401 });
  const r = await generarGlobalesPendientes({ reintentar: true });
  return Response.json({ timbradas: r.timbradas, errores: r.errores.length });
}
