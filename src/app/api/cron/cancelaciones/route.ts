import { autorizadoCron } from "@/lib/cron";
import { revisarCancelacionesPendientes } from "@/lib/facturacion/cancelar";

// Cron cada hora: revisa en FacturAPI las cancelaciones que esperan la respuesta del paciente en el portal del SAT.
// Pide «Authorization: Bearer $CRON_SECRET».
export async function GET(request: Request) {
  if (!autorizadoCron(request)) return new Response("No autorizado", { status: 401 });
  return Response.json(await revisarCancelacionesPendientes());
}
