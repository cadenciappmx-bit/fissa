// Periodos de la factura global (RMF 2.7.1.21): diaria, semanal, quincenal o mensual.
// Las fechas se cortan a la medianoche del centro de México (UTC−6, sin horario de verano desde 2022).

export type Periodicidad = "DIARIA" | "SEMANAL" | "QUINCENAL" | "MENSUAL" | "BIMESTRAL";

/** Las que puede elegir un profesional (la bimestral es solo para el antiguo RIF). */
export const PERIODICIDADES: { valor: Periodicidad; nombre: string; detalle: string }[] = [
  { valor: "DIARIA", nombre: "Diaria", detalle: "Una al terminar cada día con ventas." },
  { valor: "SEMANAL", nombre: "Semanal", detalle: "Una por semana, de lunes a domingo." },
  { valor: "QUINCENAL", nombre: "Quincenal", detalle: "Del 1 al 15 y del 16 al fin de mes." },
  { valor: "MENSUAL", nombre: "Mensual", detalle: "Una al cierre de cada mes." },
];

export const NOMBRE_PERIODICIDAD: Record<Periodicidad, string> = {
  DIARIA: "Diaria",
  SEMANAL: "Semanal",
  QUINCENAL: "Quincenal",
  MENSUAL: "Mensual",
  BIMESTRAL: "Bimestral",
};

const DESFASE = 6 * 3_600_000;
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Medianoche (hora del centro) del día dado, como instante UTC. */
const medianoche = (anio: number, mes: number, dia: number) => new Date(Date.UTC(anio, mes, dia) + DESFASE);

export type Periodo = {
  inicio: Date;
  fin: Date; // exclusivo
  meses: string; // InformacionGlobal/Meses
  anio: number;
  nombre: string; // «1 al 15 de dic 2026»
};

/**
 * El periodo al que pertenece una venta. La semana va de lunes a domingo pero se corta en el cambio de mes,
 * para que cada global ampare un solo mes (el campo Meses solo admite uno).
 */
export function periodoDe(fecha: Date, periodicidad: Periodicidad): Periodo {
  const local = new Date(fecha.getTime() - DESFASE);
  const anio = local.getUTCFullYear();
  const mes = local.getUTCMonth();
  const dia = local.getUTCDate();
  const diasDelMes = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  const mm = String(mes + 1).padStart(2, "0");
  let desde: number, hasta: number; // días del mes, «hasta» exclusivo

  switch (periodicidad) {
    case "DIARIA":
      desde = dia;
      hasta = dia + 1;
      break;
    case "SEMANAL": {
      const lunes = dia - ((local.getUTCDay() + 6) % 7);
      desde = Math.max(1, lunes);
      hasta = Math.min(diasDelMes + 1, lunes + 7);
      break;
    }
    case "QUINCENAL":
      [desde, hasta] = dia <= 15 ? [1, 16] : [16, diasDelMes + 1];
      break;
    case "MENSUAL":
      [desde, hasta] = [1, diasDelMes + 1];
      break;
    case "BIMESTRAL": {
      const primero = mes - (mes % 2);
      return {
        inicio: medianoche(anio, primero, 1),
        fin: medianoche(anio, primero + 2, 1),
        meses: String(13 + primero / 2),
        anio,
        nombre: `${MESES[primero]}–${MESES[primero + 1]} ${anio}`,
      };
    }
  }
  const nombre =
    hasta - desde === diasDelMes
      ? `${MESES[mes]} ${anio}`
      : hasta - desde === 1
        ? `${desde} de ${MESES[mes]} ${anio}`
        : `${desde} al ${hasta - 1} de ${MESES[mes]} ${anio}`;
  return { inicio: medianoche(anio, mes, desde), fin: medianoche(anio, mes, hasta), meses: mm, anio, nombre };
}

/** El periodo ya cerró: su global se timbra dentro de las 24 horas siguientes. */
export const periodoCerrado = (p: { fin: Date }, ahora: Date) => ahora.getTime() >= p.fin.getTime();

/** Hasta cuándo hay para timbrar la global de un periodo. */
export const plazoGlobal = (p: { fin: Date }) => new Date(p.fin.getTime() + 24 * 3_600_000);
