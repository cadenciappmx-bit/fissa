import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { incluirGlobalParaEntregar, nombreArchivoGlobal, pdfDeGlobal, respuestaArchivo } from "@/lib/facturacion/entregar";

export async function GET(request: Request, { params }: RouteContext<"/app/facturas/globales/[id]/pdf">) {
  const { profesional } = await requerirProfesional("facturar");
  const { id } = await params;
  const g = await db.facturaGlobal.findFirst({
    where: { id, profesionalId: profesional.id, estado: { in: ["TIMBRADA", "CANCELADA"] } },
    include: incluirGlobalParaEntregar,
  });
  if (!g) return new Response("Factura global no encontrada", { status: 404 });
  const ver = new URL(request.url).searchParams.has("ver");
  return respuestaArchivo(await pdfDeGlobal(g), nombreArchivoGlobal(g, "pdf"), "application/pdf", !ver);
}
