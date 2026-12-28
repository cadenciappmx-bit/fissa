import { zipSync } from "fflate";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  incluirGlobalParaEntregar,
  incluirPagoParaEntregar,
  incluirParaEntregar,
  nombreArchivo,
  nombreArchivoGlobal,
  nombreArchivoPago,
  logoDe,
  pdfDeFactura,
  pdfDeGlobal,
  pdfDePago,
  respuestaArchivo,
  xmlDeFactura,
  xmlDeGlobal,
  xmlDePago,
} from "@/lib/facturacion/entregar";

// Todas las facturas timbradas de un mes en un ZIP (XML y PDF), con las globales y los complementos de pago,
// para guardarlas o dárselas al contador.
// ?mes=AAAA-MM. La Ciudad de México está en UTC−6 todo el año desde 2022.
export async function GET(request: Request) {
  const { profesional } = await requerirProfesional("resumen");
  const mes = new URL(request.url).searchParams.get("mes") ?? "";
  const m = mes.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!m) return new Response("Mes no válido", { status: 400 });
  const [anio, numero] = [Number(m[1]), Number(m[2])];
  const desde = new Date(Date.UTC(anio, numero - 1, 1, 6));
  const hasta = new Date(Date.UTC(anio, numero, 1, 6));

  const facturas = await db.factura.findMany({
    where: { profesionalId: profesional.id, estado: { in: ["TIMBRADA", "CANCELADA"] }, timbrada: { gte: desde, lt: hasta } },
    include: incluirParaEntregar,
    orderBy: [{ serie: "asc" }, { folio: "asc" }],
    take: 2000,
  });
  const [globales, pagos] = await Promise.all([
    db.facturaGlobal.findMany({
      where: { profesionalId: profesional.id, estado: { in: ["TIMBRADA", "CANCELADA"] }, timbrada: { gte: desde, lt: hasta } },
      include: incluirGlobalParaEntregar,
      orderBy: [{ serie: "asc" }, { folio: "asc" }],
      take: 500,
    }),
    db.pago.findMany({
      where: { factura: { profesionalId: profesional.id }, uuidComplemento: { not: null }, timbrado: { gte: desde, lt: hasta } },
      include: incluirPagoParaEntregar,
      orderBy: [{ serie: "asc" }, { folio: "asc" }],
      take: 2000,
    }),
  ]);
  if (!facturas.length && !globales.length && !pagos.length) return new Response("No hay facturas timbradas en ese mes", { status: 404 });

  const archivos: Record<string, Uint8Array> = {};
  const logo = await logoDe(profesional.id);
  const texto = (xml: string) => new TextEncoder().encode(xml);
  for (const f of facturas) {
    const xml = await xmlDeFactura(f);
    archivos[`xml/${nombreArchivo(f, "xml")}`] = texto(xml);
    archivos[`pdf/${nombreArchivo(f, "pdf")}`] = await pdfDeFactura(f, xml, logo);
  }
  for (const g of globales) {
    const xml = await xmlDeGlobal(g);
    archivos[`globales/${nombreArchivoGlobal(g, "xml")}`] = texto(xml);
    archivos[`globales/${nombreArchivoGlobal(g, "pdf")}`] = await pdfDeGlobal(g, xml, logo);
  }
  for (const p of pagos) {
    const xml = await xmlDePago(p);
    archivos[`pagos/${nombreArchivoPago(p, "xml")}`] = texto(xml);
    archivos[`pagos/${nombreArchivoPago(p, "pdf")}`] = await pdfDePago(p, xml, logo);
  }
  return respuestaArchivo(zipSync(archivos, { level: 6 }), `Facturas_${mes}.zip`, "application/zip");
}
