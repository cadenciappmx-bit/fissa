import "server-only";
import { db } from "@/lib/db";
import { ultimosMeses, type Mes } from "@/lib/meses";

export { cambioPorcentual, ultimosMeses } from "@/lib/meses";

// Números del tablero de Inicio.

export type Tablero = {
  meses: (Mes & { facturado: number; facturas: number })[];
  mes: { facturado: number; facturas: number; iva: number; ventasPublico: number; montoVentasPublico: number };
  mesPasado: { facturado: number; facturas: number; mismoCorte: number };
  porCobrar: { monto: number; facturas: number };
};

/** Totales del mes, comparación con el mes pasado (al mismo día) y los últimos meses (6 por omisión). */
export async function datosDelTablero(profesionalId: string, ahora = new Date(), cuantos = 6): Promise<Tablero> {
  const meses = ultimosMeses(ahora, Math.max(2, cuantos));
  const actual = meses[meses.length - 1];
  const pasado = meses[meses.length - 2];
  const [facturas, globales, ventas, ppd] = await Promise.all([
    db.factura.findMany({
      where: { profesionalId, estado: "TIMBRADA", timbrada: { gte: meses[0].inicio } },
      select: { timbrada: true, total: true, ivaTrasladado: true },
    }),
    // Las ventas al público cuentan como facturadas cuando se timbra su factura global.
    db.facturaGlobal.findMany({
      where: { profesionalId, estado: "TIMBRADA", timbrada: { gte: meses[0].inicio } },
      select: { timbrada: true, total: true, ivaTrasladado: true },
    }),
    db.factura.aggregate({
      where: { profesionalId, estado: "VENTA_PUBLICO", OR: [{ facturaGlobalId: null }, { facturaGlobal: { estado: "ABIERTA" } }] },
      _count: true,
      _sum: { total: true },
    }),
    db.factura.findMany({
      where: { profesionalId, estado: "TIMBRADA", metodoPago: "PPD" },
      select: { total: true, pagos: { where: { cancelado: null, uuidComplemento: { not: null } }, select: { monto: true } } },
    }),
  ]);
  const timbradas = [...facturas, ...globales];

  const porMes = meses.map((m) => {
    const delMes = timbradas.filter((f) => f.timbrada! >= m.inicio && f.timbrada! < m.fin);
    return { ...m, facturado: suma(delMes.map((f) => f.total)), facturas: delMes.length };
  });
  const delActual = timbradas.filter((f) => f.timbrada! >= actual.inicio);
  // Mismo corte: del 1 al mismo día y hora del mes pasado, para comparar parejo.
  const corte = new Date(pasado.inicio.getTime() + (ahora.getTime() - actual.inicio.getTime()));
  const mismoCorte = suma(timbradas.filter((f) => f.timbrada! >= pasado.inicio && f.timbrada! < corte && f.timbrada! < pasado.fin).map((f) => f.total));

  let porCobrar = 0;
  let facturasPorCobrar = 0;
  for (const f of ppd) {
    const falta = Number(f.total) - suma(f.pagos.map((p) => p.monto));
    if (falta > 0.005) {
      porCobrar += falta;
      facturasPorCobrar++;
    }
  }

  return {
    meses: porMes,
    mes: {
      facturado: porMes[porMes.length - 1].facturado,
      facturas: porMes[porMes.length - 1].facturas,
      iva: suma(delActual.map((f) => f.ivaTrasladado)),
      ventasPublico: ventas._count,
      montoVentasPublico: Number(ventas._sum.total ?? 0),
    },
    mesPasado: { facturado: porMes[porMes.length - 2].facturado, facturas: porMes[porMes.length - 2].facturas, mismoCorte },
    porCobrar: { monto: Math.round(porCobrar * 100) / 100, facturas: facturasPorCobrar },
  };
}

function suma(valores: { toString(): string }[]): number {
  return Math.round(valores.reduce<number>((s, v) => s + Number(v.toString()), 0) * 100) / 100;
}
