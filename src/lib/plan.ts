// Plan de Fissa y estado de la cuenta. Del documento maestro:
// decidido: $199 al mes con facturas ilimitadas (uso justo de 300 al mes) y $99 por profesional adicional;
// prueba gratis de 30 días sin tarjeta, recepción incluida y cobro por transferencia registrada a mano.
// Cada mes pagado empieza el día en que terminó la prueba (si terminó el 16, los meses van del 16 al 15).

export const PLAN = {
  nombre: "Plan Fissa",
  precio: 199,
  profesionalAdicional: 99,
  usoJusto: 300, // timbres al mes
  pruebaDias: 30,
  limitePrueba: 30, // facturas timbradas en la prueba gratis (cada timbre cuesta); con un pago ya no hay tope
  avisoPruebaFacturas: 5, // con 5 facturas de prueba o menos, el aviso también va en ámbar
  avisoPruebaDias: 7, // la última semana de la prueba el aviso va en ámbar y llega un correo
  graciaDias: 10, // días después de vencer un mes pagado en los que aún se puede facturar (la prueba no tiene)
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

/** Medianoche del centro de México con la que empieza el día de `fecha`. */
export function inicioDelDia(fecha: Date): Date {
  const local = new Date(fecha.getTime() - DESFASE);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + DESFASE);
}

/** Día del mes (1–31, centro de México) en que empiezan los meses de la cuenta: el día en que terminó la prueba. */
export function anclaDe(finPrueba: Date): number {
  return new Date(finPrueba.getTime() - DESFASE).getUTCDate();
}

/** Día `ancla` del periodo «AAAA-MM» a medianoche del centro; si el mes es más corto, su último día. */
function diaDelPeriodo(periodo: string, ancla: number): Date {
  const [a, m] = periodo.split("-").map(Number);
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1, Math.min(ancla, dias)) + DESFASE);
}

/**
 * El mes de servicio que empieza en el periodo «AAAA-MM»: del día ancla de ese mes al del siguiente.
 * Con ancla 1 es el mes del calendario (las cuentas creadas antes de 2027 quedan igual).
 */
export function limitesCiclo(periodo: string, ancla: number): { inicio: Date; fin: Date } {
  return { inicio: diaDelPeriodo(periodo, ancla), fin: diaDelPeriodo(periodoSiguiente(periodo), ancla) };
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export function nombrePeriodo(periodo: string): string {
  const [a, m] = periodo.split("-").map(Number);
  return `${MESES[m - 1]} ${a}`;
}

/** Lo que paga al mes: el plan más cada profesional adicional activo. Recepción va incluida. */
export function montoMensual(adicionales: number): number {
  return PLAN.precio + PLAN.profesionalAdicional * Math.max(0, adicionales);
}

/** `ancla`: día del mes en que empiezan sus meses pagados. `finDePrueba` en VENCIDA: se acabó la prueba y nunca pagó. */
export type EstadoCuenta =
  | { estado: "PRUEBA"; hasta: Date; dias: number; ancla: number; puedeFacturar: true }
  | { estado: "ACTIVA"; hasta: Date; ancla: number; puedeFacturar: true }
  | { estado: "POR_PAGAR"; vencio: Date; limite: Date; dias: number; ancla: number; puedeFacturar: true }
  | { estado: "VENCIDA"; vencio: Date; finDePrueba: boolean; ancla: number; puedeFacturar: false };

/**
 * Hasta cuándo está cubierta la cuenta: la prueba o el último mes pagado (lo que llegue más lejos).
 * La prueba termina el día 30 sin días extra. Si ya pagó algún mes y se atrasa, tiene unos días de gracia.
 * Sin plan vigente no se pueden hacer facturas nuevas, pero la cuenta y sus datos se quedan: puede entrar,
 * descargar, cobrar complementos, cancelar y hacer la factura global, que son obligaciones del profesional.
 */
export function estadoCuenta(c: { creado: Date; pruebaHasta: Date | null; pagos: { periodo: string; pagado: boolean }[] }, ahora: Date): EstadoCuenta {
  const prueba = c.pruebaHasta ?? finDePrueba(c.creado);
  const ancla = anclaDe(prueba);
  if (ahora < prueba) return { estado: "PRUEBA", hasta: prueba, dias: Math.ceil((prueba.getTime() - ahora.getTime()) / DIA), ancla, puedeFacturar: true };
  const cubierto = c.pagos
    .filter((p) => p.pagado && periodoValido(p.periodo))
    .map((p) => limitesCiclo(p.periodo, ancla).fin)
    .reduce((max, f) => (f > max ? f : max), prueba);
  if (ahora < cubierto) return { estado: "ACTIVA", hasta: cubierto, ancla, puedeFacturar: true };
  const pagoAlguno = cubierto > prueba;
  const limite = new Date(cubierto.getTime() + PLAN.graciaDias * DIA);
  if (pagoAlguno && ahora < limite) {
    return { estado: "POR_PAGAR", vencio: cubierto, limite, dias: Math.ceil((limite.getTime() - ahora.getTime()) / DIA), ancla, puedeFacturar: true };
  }
  return { estado: "VENCIDA", vencio: cubierto, finDePrueba: !pagoAlguno, ancla, puedeFacturar: false };
}

/**
 * El mes que toca pagar: al corriente, el que empieza cuando se acaba lo cubierto; atrasado, el mes en curso
 * (no se cobran los meses que no usó).
 */
export function periodoPorPagar(e: EstadoCuenta, ahora: Date): string {
  if (e.estado === "PRUEBA" || e.estado === "ACTIVA") return periodoDe(e.hasta);
  const actual = periodoDe(ahora);
  return ahora < limitesCiclo(actual, e.ancla).inicio ? periodoAnterior(actual) : actual;
}

/**
 * Fin de la prueba: 30 días contando el del registro, hasta la medianoche del centro de México.
 * Quien se registra el 1 de enero tiene hasta el 30 de enero incluido.
 */
export function finDePrueba(creado: Date): Date {
  return new Date(inicioDelDia(creado).getTime() + PLAN.pruebaDias * DIA);
}

/** El último día que cubre una fecha de fin a medianoche (para decir «hasta el 30 de enero»). */
export function ultimoDia(fin: Date): Date {
  return new Date(fin.getTime() - 1);
}

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/**
 * Cómo se llama un mes pagado: con ancla 1 es el mes del calendario («enero 2027»); si no, sus fechas
 * («16 ene – 15 feb 2027»). `mayuscula` para listas.
 */
export function nombreCiclo(periodo: string, ancla: number, mayuscula = false): string {
  let texto: string;
  if (ancla === 1) texto = nombrePeriodo(periodo);
  else {
    const { inicio, fin } = limitesCiclo(periodo, ancla);
    const a = new Date(inicio.getTime() - DESFASE);
    const b = new Date(ultimoDia(fin).getTime() - DESFASE);
    const anioA = a.getUTCFullYear() !== b.getUTCFullYear() ? ` ${a.getUTCFullYear()}` : "";
    texto = `${a.getUTCDate()} ${MESES_CORTOS[a.getUTCMonth()]}${anioA} – ${b.getUTCDate()} ${MESES_CORTOS[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
  }
  return mayuscula ? texto.charAt(0).toUpperCase() + texto.slice(1) : texto;
}

export const ETIQUETA_ESTADO: Record<EstadoCuenta["estado"], { texto: string; tono: "verde" | "gris" | "ambar" }> = {
  PRUEBA: { texto: "En prueba", tono: "gris" },
  ACTIVA: { texto: "Al corriente", tono: "verde" },
  POR_PAGAR: { texto: "Por pagar", tono: "ambar" },
  VENCIDA: { texto: "Vencida", tono: "ambar" },
};

/** La etiqueta del estado: si la prueba terminó sin pagar, lo dice así en lugar de «Vencida». */
export function etiquetaEstado(e: EstadoCuenta): { texto: string; tono: "verde" | "gris" | "ambar" } {
  if (e.estado === "VENCIDA" && e.finDePrueba) return { texto: "Prueba terminada", tono: "ambar" };
  return ETIQUETA_ESTADO[e.estado];
}

/** «Prueba gratis hasta el», «Pagado hasta el», «La prueba terminó el»… y la fecha del último día cubierto. */
export function fechaDelPlan(e: EstadoCuenta): { texto: string; fecha: Date } {
  if (e.estado === "PRUEBA") return { texto: "Prueba gratis hasta el", fecha: ultimoDia(e.hasta) };
  if (e.estado === "ACTIVA") return { texto: "Pagado hasta el", fecha: ultimoDia(e.hasta) };
  if (e.estado === "VENCIDA" && e.finDePrueba) return { texto: "La prueba terminó el", fecha: ultimoDia(e.vencio) };
  return { texto: "Pagado hasta el", fecha: ultimoDia(e.vencio) };
}

export function periodoSiguiente(p: string): string {
  const [a, m] = p.split("-").map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
}

export function periodoAnterior(p: string): string {
  const [a, m] = p.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}
