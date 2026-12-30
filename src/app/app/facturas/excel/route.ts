import { ESTADO_FACTURA } from "@/app/app/facturas/etiquetas";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { libroExcel, type Columna } from "@/lib/excel/escribir";
import { filtrosDeLista, ZONA_MS } from "@/lib/facturacion/filtros-lista";
import { saldoDe } from "@/lib/fiscal/pagos";
import { FORMAS_DE_PAGO } from "@/lib/fiscal/motor";

// Las facturas de Mis facturas en Excel, con los mismos filtros que la lista (?ver, ?q, ?mes), para el contador
// o para cuadrar con el banco. Trae montos, así que solo la descarga quien puede ver el resumen (la titular).
const COLUMNAS: Columna[] = [
  { titulo: "Fecha", ancho: 17, tipo: "fecha" },
  { titulo: "Folio", ancho: 12 },
  { titulo: "Estado", ancho: 16 },
  { titulo: "Paciente o receptor", ancho: 34 },
  { titulo: "RFC", ancho: 15 },
  { titulo: "Consultorio", ancho: 22 },
  { titulo: "Forma de pago", ancho: 19 },
  { titulo: "Cómo se paga", ancho: 26 },
  { titulo: "Subtotal", ancho: 13, tipo: "pesos" },
  { titulo: "IVA", ancho: 12, tipo: "pesos" },
  { titulo: "ISR retenido", ancho: 13, tipo: "pesos" },
  { titulo: "IVA retenido", ancho: 13, tipo: "pesos" },
  { titulo: "Total", ancho: 13, tipo: "pesos" },
  { titulo: "Por cobrar", ancho: 13, tipo: "pesos" },
  { titulo: "Folio fiscal (UUID)", ancho: 39 },
  { titulo: "Cancelada el", ancho: 17, tipo: "fecha" },
];

const FORMA = new Map<string, string>([...FORMAS_DE_PAGO.map((f) => [f.clave, f.texto] as [string, string]), ["99", "Por definir"]]);
/** Excel no guarda zona horaria: se escribe la hora de la Ciudad de México (UTC−6). */
const local = (d: Date | null) => (d ? new Date(d.getTime() - ZONA_MS) : null);

export async function GET(request: Request) {
  const { profesional } = await requerirProfesional("resumen");
  const parametros = Object.fromEntries(new URL(request.url).searchParams);
  const { filtro, mes, where } = filtrosDeLista(profesional.id, parametros);

  const facturas = await db.factura.findMany({
    where,
    orderBy: { creado: "asc" },
    take: 5000,
    include: {
      paciente: { select: { nombre: true, rfc: true } },
      consultorio: { select: { nombre: true } },
      pagos: { where: { cancelado: null, uuidComplemento: { not: null } }, select: { monto: true, cancelado: true } },
    },
  });

  const filas = facturas
    .sort((a, b) => (a.timbrada ?? a.creado).getTime() - (b.timbrada ?? b.creado).getTime())
    .map((f) => ({ f, saldo: f.metodoPago === "PPD" && f.estado === "TIMBRADA" ? saldoDe(f.total, f.pagos).saldo : 0 }))
    .filter(({ saldo }) => filtro !== "cobrar" || saldo > 0)
    .map(({ f, saldo }) => {
      const publico = f.estado === "VENTA_PUBLICO";
      return [
        local(f.timbrada ?? f.creado),
        f.serie && f.folio ? `${f.serie}-${f.folio}` : publico ? "Para la global" : "Sin folio",
        ESTADO_FACTURA[f.estado].texto,
        f.receptorNombre ?? f.paciente?.nombre ?? (publico ? "Público en general" : ""),
        f.receptorRfc ?? f.paciente?.rfc ?? "",
        f.consultorio.nombre,
        FORMA.get(f.formaPago) ?? f.formaPago,
        f.metodoPago === "PPD" ? "En parcialidades o después" : "De contado",
        Number(f.subtotal),
        Number(f.ivaTrasladado),
        Number(f.isrRetenido) || null,
        Number(f.ivaRetenido) || null,
        Number(f.total),
        saldo || null,
        f.uuid ?? "",
        local(f.cancelada),
      ];
    });

  const libro = libroExcel({ hoja: "Facturas", columnas: COLUMNAS, filas });
  const nombre = ["facturas", /^\d{4}-\d{2}$/.test(mes) ? mes : null, filtro !== "todas" ? filtro : null].filter(Boolean).join("-");
  return new Response(Buffer.from(libro), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}.xlsx"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
