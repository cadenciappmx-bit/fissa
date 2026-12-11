import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { incluirParaEntregar, nombreArchivo, respuestaArchivo, xmlDeFactura } from "@/lib/facturacion/entregar";

export async function GET(_request: Request, { params }: RouteContext<"/app/facturas/[id]/xml">) {
  const { profesional } = await requerirProfesional("facturar");
  const { id } = await params;
  const f = await db.factura.findFirst({
    where: { id, profesionalId: profesional.id, estado: { in: ["TIMBRADA", "CANCELADA"] } },
    include: incluirParaEntregar,
  });
  if (!f) return new Response("Factura no encontrada", { status: 404 });
  return respuestaArchivo(await xmlDeFactura(f), nombreArchivo(f, "xml"), "application/xml; charset=utf-8");
}
