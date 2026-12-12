import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { incluirPagoParaEntregar, nombreArchivoPago, pdfDePago, respuestaArchivo } from "@/lib/facturacion/entregar";

// PDF del comprobante de pago. Con ?ver=1 se abre en el navegador.
export async function GET(request: Request, { params }: RouteContext<"/app/facturas/[id]/pagos/[pagoId]/pdf">) {
  const { profesional } = await requerirProfesional("facturar");
  const { id, pagoId } = await params;
  const p = await db.pago.findFirst({
    where: { id: pagoId, facturaId: id, factura: { profesionalId: profesional.id }, uuidComplemento: { not: null } },
    include: incluirPagoParaEntregar,
  });
  if (!p) return new Response("Pago no encontrado", { status: 404 });
  const ver = new URL(request.url).searchParams.has("ver");
  return respuestaArchivo(await pdfDePago(p), nombreArchivoPago(p, "pdf"), "application/pdf", !ver);
}
