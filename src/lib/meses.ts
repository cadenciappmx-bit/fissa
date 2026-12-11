// Meses del tablero: se cortan a medianoche del centro de México (UTC−6, sin horario de verano).

const DESFASE_HORAS = 6;
const NOMBRES_MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const NOMBRES_MES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export type Mes = { anio: number; mes: number; inicio: Date; fin: Date; corto: string; largo: string };

function mesDe(anio: number, mes: number): Mes {
  const a = anio + Math.floor(mes / 12);
  const m = ((mes % 12) + 12) % 12;
  return {
    anio: a,
    mes: m,
    inicio: new Date(Date.UTC(a, m, 1, DESFASE_HORAS)),
    fin: new Date(Date.UTC(a, m + 1, 1, DESFASE_HORAS)),
    corto: NOMBRES_MES[m],
    largo: NOMBRES_MES_LARGO[m],
  };
}

/** Los últimos `n` meses, del más viejo al actual. */
export function ultimosMeses(ahora: Date, n: number): Mes[] {
  const local = new Date(ahora.getTime() - DESFASE_HORAS * 3600_000);
  const anio = local.getUTCFullYear();
  const mes = local.getUTCMonth();
  return Array.from({ length: n }, (_, i) => mesDe(anio, mes - (n - 1 - i)));
}

/** «+12%» / «−8%» contra el mes pasado al mismo día; null si no hay con qué comparar. */
export function cambioPorcentual(actual: number, antes: number): number | null {
  if (antes <= 0) return null;
  return Math.round(((actual - antes) / antes) * 100);
}
