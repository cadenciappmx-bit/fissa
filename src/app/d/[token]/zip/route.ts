import { respuestaArchivo } from "@/lib/facturacion/entregar";
import { buscarEnvioDeducibles, zipDeEnvio } from "@/lib/resumen/envios";

// Todas las facturas deducibles del año (PDF y XML) más el resumen, en un ZIP.
export async function GET(_: Request, { params }: RouteContext<"/d/[token]/zip">) {
  const { token } = await params;
  const { estado, envio } = await buscarEnvioDeducibles(token);
  if (estado !== "vigente" || !envio) return new Response("Este link ya no sirve. Pide uno nuevo.", { status: 404 });
  return respuestaArchivo(await zipDeEnvio(envio), `facturas-deducibles-${envio.anio}.zip`, "application/zip");
}
