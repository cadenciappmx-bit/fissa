// Pagos de facturas a crédito (PPD) y su complemento (hoja «Reglas al facturar», fila 4).

const r2 = (n: number) => Math.round(n * 100) / 100;
const DESFASE = 6 * 3_600_000;

type PagoParaSaldo = { monto: number | { toString(): string }; cancelado: Date | null };

/** Lo pagado y lo que falta de una factura, sin contar pagos cancelados. */
export function saldoDe(total: number | { toString(): string }, pagos: PagoParaSaldo[]) {
  const vigentes = pagos.filter((p) => !p.cancelado);
  const pagado = r2(vigentes.reduce((s, p) => s + Number(p.monto.toString()), 0));
  const t = Number(total.toString());
  return { total: t, pagado, saldo: r2(t - pagado), parcialidad: vigentes.length + 1 };
}

/** El complemento se emite a más tardar el día 5 del mes siguiente al pago. */
export function plazoComplemento(fechaPago: Date): Date {
  const local = new Date(fechaPago.getTime() - DESFASE);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 6) + DESFASE); // exclusivo: hasta el día 5 completo
}

/** Del «AAAA-MM-DD» del formulario al mediodía de ese día en el centro de México. */
export function fechaDePago(texto: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!m) return null;
  const f = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 18));
  return f.getUTCDate() === Number(m[3]) ? f : null;
}

/** Hoy en el centro de México, como «AAAA-MM-DD». */
export const hoyLocal = (ahora: Date) => new Date(ahora.getTime() - DESFASE).toISOString().slice(0, 10);

export type DatosNuevoPago = { monto: number; fecha: Date; saldo: number; timbrada: Date; ahora: Date };

export function revisarPago(d: DatosNuevoPago): string | null {
  if (!(d.monto > 0)) return "Escribe cuánto te pagaron.";
  if (r2(d.monto) !== d.monto) return "El monto lleva máximo dos decimales.";
  if (d.monto > d.saldo) return `Es más de lo que falta por pagar (${d.saldo.toLocaleString("es-MX", { style: "currency", currency: "MXN" })}).`;
  if (hoyLocal(d.fecha) > hoyLocal(d.ahora)) return "La fecha del pago no puede ser en el futuro.";
  if (hoyLocal(d.fecha) < hoyLocal(d.timbrada)) return "La fecha del pago no puede ser antes de la factura.";
  return null;
}
