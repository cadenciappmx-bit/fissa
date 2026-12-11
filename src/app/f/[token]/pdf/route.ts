import { buscarDescarga, nombreArchivo, pdfDeFactura, respuestaArchivo } from "@/lib/facturacion/entregar";

// Descarga del paciente con su link (sin cuenta). Con ?ver=1 se abre en el navegador.
export async function GET(request: Request, { params }: RouteContext<"/f/[token]/pdf">) {
  const { token } = await params;
  const { estado, factura } = await buscarDescarga(token);
  if (estado !== "vigente" || !factura) return new Response("Este link ya no sirve. Pide uno nuevo.", { status: 404 });
  const ver = new URL(request.url).searchParams.has("ver");
  return respuestaArchivo(await pdfDeFactura(factura), nombreArchivo(factura, "pdf"), "application/pdf", !ver);
}
