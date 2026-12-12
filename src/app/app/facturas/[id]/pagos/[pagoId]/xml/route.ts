import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { incluirPagoParaEntregar, nombreArchivoPago, respuestaArchivo, xmlDePago } from "@/lib/facturacion/entregar";

export async function GET(_request: Request, { params }: RouteContext<"/app/facturas/[id]/pagos/[pagoId]/xml">) {
  const { profesional } = await requerirProfesional("facturar");
  const { id, pagoId } = await params;
  const p = await db.pago.findFirst({
    where: { id: pagoId, facturaId: id, factura: { profesionalId: profesional.id }, uuidComplemento: { not: null } },
    include: incluirPagoParaEntregar,
  });
  if (!p) return new Response("Pago no encontrado", { status: 404 });
  return respuestaArchivo(await xmlDePago(p), nombreArchivoPago(p, "xml"), "application/xml; charset=utf-8");
}
