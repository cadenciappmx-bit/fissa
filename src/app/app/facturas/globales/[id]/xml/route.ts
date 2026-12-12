import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { incluirGlobalParaEntregar, nombreArchivoGlobal, respuestaArchivo, xmlDeGlobal } from "@/lib/facturacion/entregar";

export async function GET(_request: Request, { params }: RouteContext<"/app/facturas/globales/[id]/xml">) {
  const { profesional } = await requerirProfesional("facturar");
  const { id } = await params;
  const g = await db.facturaGlobal.findFirst({
    where: { id, profesionalId: profesional.id, estado: { in: ["TIMBRADA", "CANCELADA"] } },
    include: incluirGlobalParaEntregar,
  });
  if (!g) return new Response("Factura global no encontrada", { status: 404 });
  return respuestaArchivo(await xmlDeGlobal(g), nombreArchivoGlobal(g, "xml"), "application/xml; charset=utf-8");
}
