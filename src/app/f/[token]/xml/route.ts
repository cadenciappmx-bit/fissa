import { buscarDescarga, nombreArchivo, respuestaArchivo, xmlDeFactura } from "@/lib/facturacion/entregar";

export async function GET(_request: Request, { params }: RouteContext<"/f/[token]/xml">) {
  const { token } = await params;
  const { estado, factura } = await buscarDescarga(token);
  if (estado !== "vigente" || !factura) return new Response("Este link ya no sirve. Pide uno nuevo.", { status: 404 });
  return respuestaArchivo(await xmlDeFactura(factura), nombreArchivo(factura, "xml"), "application/xml; charset=utf-8");
}
