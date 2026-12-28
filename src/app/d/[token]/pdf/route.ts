import { respuestaArchivo } from "@/lib/facturacion/entregar";
import { buscarEnvioDeducibles, pdfDeEnvio } from "@/lib/resumen/envios";

// Resumen de deducibles del paciente con su link (sin cuenta).
export async function GET(_: Request, { params }: RouteContext<"/d/[token]/pdf">) {
  const { token } = await params;
  const { estado, envio } = await buscarEnvioDeducibles(token);
  if (estado !== "vigente" || !envio) return new Response("Este link ya no sirve. Pide uno nuevo.", { status: 404 });
  return respuestaArchivo(await pdfDeEnvio(envio), `deducibles-${envio.anio}.pdf`, "application/pdf");
}
