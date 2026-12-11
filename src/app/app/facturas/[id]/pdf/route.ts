import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { incluirParaEntregar, nombreArchivo, pdfDeFactura, respuestaArchivo } from "@/lib/facturacion/entregar";

// PDF de una factura timbrada. Con ?ver=1 se abre en el navegador en lugar de descargarse.
export async function GET(request: Request, { params }: RouteContext<"/app/facturas/[id]/pdf">) {
  const { profesional } = await requerirProfesional("facturar");
  const { id } = await params;
  const f = await db.factura.findFirst({
    where: { id, profesionalId: profesional.id, estado: { in: ["TIMBRADA", "CANCELADA"] } },
    include: incluirParaEntregar,
  });
  if (!f) return new Response("Factura no encontrada", { status: 404 });
  const ver = new URL(request.url).searchParams.has("ver");
  return respuestaArchivo(await pdfDeFactura(f), nombreArchivo(f, "pdf"), "application/pdf", !ver);
}
