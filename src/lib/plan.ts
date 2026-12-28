// Plan de Fissa y estado de la cuenta. Del documento maestro:
// decidido: $199 al mes con facturas ilimitadas (uso justo de 300 al mes) y $99 por profesional adicional;
// propuesta: prueba gratis de 30 días sin tarjeta, recepción incluida y cobro por transferencia registrada a mano.

export const PLAN = {
  nombre: "Plan Fissa",
  precio: 199,
  profesionalAdicional: 99,
  usoJusto: 300, // timbres al mes
  pruebaDias: 30,
  graciaDias: 10, // días después de vencer en los que aún se puede facturar
  costoTimbre: 0.6, // estimado por timbre con FacturAPI (para el panel de administración)
} as const;

const DIA = 86_400_000;
const DESFASE = 6 * 3_600_000; // centro de México, UTC−6

/** «2026-12» del momento dado, en hora del centro de México. */
export function periodoDe(fecha: Date): string {
  const local = new Date(fecha.getTime() - DESFASE);
  return `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Inicio (medianoche del centro) del periodo «AAAA-MM» y del siguiente. */
export function limitesPeriodo(periodo: string): { inicio: Date; fin: Date } {
  const [a, m] = periodo.split("-").map(Number);
  return { inicio: new Date(Date.UTC(a, m - 1, 1) + DESFASE), fin: new Date(Date.UTC(a, m, 1) + DESFASE) };
}

export const periodoValido = (p: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(p);

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export function nombrePeriodo(periodo: string): string {
  const [a, m] = periodo.split("-").map(Number);
  return `${MESES[m - 1]} ${a}`;
}

/** Lo que paga al mes: el plan más cada profesional adicional activo. Recepción va incluida. */
export function montoMensual(adicionales: number): number {
  return PLAN.precio + PLAN.profesionalAdicional * Math.max(0, adicionales);
}

export type EstadoCuenta =
  | { estado: "PRUEBA"; hasta: Date; dias: number; puedeFacturar: true }
  | { estado: "ACTIVA"; hasta: Date; puedeFacturar: true }
  | { estado: "POR_PAGAR"; vencio: Date; limite: Date; dias: number; puedeFacturar: true }
  | { estado: "VENCIDA"; vencio: Date; puedeFacturar: false };

/**
 * Hasta cuándo está cubierta la cuenta: la prueba o el último mes pagado (lo que llegue más lejos).
 * Después vienen unos días de gracia; pasados, ya no se pueden hacer facturas nuevas (sí descargar, cobrar
 * complementos, cancelar y la factura global, que son obligaciones del profesional).
 */
export function estadoCuenta(c: { creado: Date; pruebaHasta: Date | null; pagos: { periodo: string; pagado: boolean }[] }, ahora: Date): EstadoCuenta {
  const prueba = c.pruebaHasta ?? finDePrueba(c.creado);
  if (ahora < prueba) return { estado: "PRUEBA", hasta: prueba, dias: Math.ceil((prueba.getTime() - ahora.getTime()) / DIA), puedeFacturar: true };
  const cubierto = c.pagos
    .filter((p) => p.pagado && periodoValido(p.periodo))
    .map((p) => limitesPeriodo(p.periodo).fin)
    .reduce((max, f) => (f > max ? f : max), prueba);
  if (ahora < cubierto) return { estado: "ACTIVA", hasta: cubierto, puedeFacturar: true };
  const limite = new Date(cubierto.getTime() + PLAN.graciaDias * DIA);
  if (ahora < limite) return { estado: "POR_PAGAR", vencio: cubierto, limite, dias: Math.ceil((limite.getTime() - ahora.getTime()) / DIA), puedeFacturar: true };
  return { estado: "VENCIDA", vencio: cubierto, puedeFacturar: false };
}

/**
 * El mes que toca pagar: al corriente, el que empieza cuando se acaba lo cubierto; atrasado, el mes en curso
 * (no se cobran los meses que no usó).
 */
export function periodoPorPagar(e: EstadoCuenta, ahora: Date): string {
  if (e.estado === "PRUEBA" || e.estado === "ACTIVA") return periodoDe(e.hasta);
  return periodoDe(ahora);
}

/**
 * Fin de la prueba: al menos 30 días, redondeado al fin de ese mes. Así los meses pagados empiezan
 * justo donde acaba la prueba y nadie paga un mes completo por unos días.
 */
export function finDePrueba(creado: Date): Date {
  return limitesPeriodo(periodoDe(new Date(creado.getTime() + PLAN.pruebaDias * DIA))).fin;
}

export const ETIQUETA_ESTADO: Record<EstadoCuenta["estado"], { texto: string; tono: "verde" | "gris" | "ambar" }> = {
  PRUEBA: { texto: "En prueba", tono: "gris" },
  ACTIVA: { texto: "Al corriente", tono: "verde" },
  POR_PAGAR: { texto: "Por pagar", tono: "ambar" },
  VENCIDA: { texto: "Vencida", tono: "ambar" },
};

export function periodoSiguiente(p: string): string {
  const [a, m] = p.split("-").map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
}
