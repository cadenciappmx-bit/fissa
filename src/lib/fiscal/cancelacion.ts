// Reglas de cancelación (hoja «Reglas al facturar», fila 20, y RMF 2026 regla 2.7.1.34).
// Puras: las usa la pantalla para explicar y el simulador para responder como lo haría el SAT.

export const MOTIVOS_CANCELACION = {
  "01": "Tiene errores y la reemplaza otra factura",
  "02": "Tiene errores y no se va a reemplazar",
  "03": "La operación no se llevó a cabo",
  "04": "Una venta de la factura global se facturó a nombre del paciente",
} as const;
export type MotivoCancelacion = keyof typeof MOTIVOS_CANCELACION;

const ZONA = "America/Mexico_City";
const dia = (f: Date) => f.toLocaleDateString("en-CA", { timeZone: ZONA }); // AAAA-MM-DD

/**
 * Hasta cuándo se puede cancelar: el mes en que se presenta la declaración anual del año en que se
 * emitió. Para personas físicas es abril del año siguiente (CFF art. 29-A, cuarto párrafo, desde 2026).
 */
export function limiteParaCancelar(timbrada: Date): Date {
  const anio = Number(dia(timbrada).slice(0, 4));
  return new Date(Date.UTC(anio + 1, 4, 1, 6)); // 1 de mayo, 00:00 en el centro de México (exclusivo)
}

/**
 * Si el receptor tiene que aceptar la cancelación. No hace falta cuando el total es de hasta $1,000,
 * cuando es a público en general (factura global), en complementos de pago (total 0) o si se cancela
 * a más tardar el día siguiente al que se emitió.
 */
export function requiereAceptacion(d: { total: number; receptorRfc: string | null; timbrada: Date; ahora: Date }): boolean {
  if (d.total <= 1000) return false;
  if (!d.receptorRfc || d.receptorRfc === "XAXX010101000") return false;
  const siguiente = new Date(d.timbrada.getTime() + 86_400_000);
  if (dia(d.ahora) <= dia(siguiente)) return false;
  return true;
}

/** Los motivos que puede elegir el profesional, en sus palabras (el 04 lo usa Fissa con la factura global). */
export const MOTIVOS_EN_PALABRAS: { motivo: Exclude<MotivoCancelacion, "04">; titulo: string; detalle: string }[] = [
  { motivo: "01", titulo: "Tiene un error y la voy a rehacer", detalle: "Haces la factura correcta y Fissa cancela esta en cuanto se timbre la nueva." },
  { motivo: "02", titulo: "Tiene un error y no la voy a rehacer", detalle: "Por ejemplo, si se hizo dos veces o al paciente equivocado." },
  { motivo: "03", titulo: "La consulta o la venta no se hizo", detalle: "Se facturó por adelantado y al final no se llevó a cabo." },
];

export type FacturaParaCancelar = {
  estado: string;
  timbrada: Date | null;
  cancelacionSolicitada: Date | null;
  metodoPago: string;
  pagosActivos: number;
};

/** Si se puede pedir la cancelación; si no, por qué (en palabras del profesional). */
export function revisarCancelacion(f: FacturaParaCancelar, ahora: Date): { ok: true } | { ok: false; razon: string } {
  if (f.estado === "CANCELADA") return { ok: false, razon: "Esta factura ya está cancelada." };
  if (f.estado !== "TIMBRADA" || !f.timbrada) return { ok: false, razon: "Solo se cancelan facturas timbradas." };
  if (f.cancelacionSolicitada) return { ok: false, razon: "Ya se pidió la cancelación: falta que el paciente la acepte." };
  if (f.pagosActivos > 0)
    return { ok: false, razon: "Tiene pagos registrados. Primero cancela sus comprobantes de pago y luego la factura." };
  if (ahora.getTime() >= limiteParaCancelar(f.timbrada).getTime())
    return { ok: false, razon: "Ya pasó el plazo para cancelarla (abril del año siguiente al que se emitió). Si hay que corregir algo, se hace con una nota de crédito." };
  return { ok: true };
}
