// Fechas en español de México. Se fija la zona horaria para que el servidor (en UTC) muestre la fecha local.
const ZONA = "America/Mexico_City";

export function fechaCorta(fecha: Date): string {
  return fecha.toLocaleDateString("es-MX", { day: "numeric", month: "long", timeZone: ZONA });
}

export function fechaConHora(fecha: Date): string {
  return fecha.toLocaleString("es-MX", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: ZONA });
}

/** Cierra una frase con punto sin repetirlo («… a las 6:39 p.m.» no lleva otro). */
export const conPunto = (texto: string) => (texto.endsWith(".") ? texto : `${texto}.`);

export function fechaConAnio(fecha: Date): string {
  return fecha.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: ZONA });
}
