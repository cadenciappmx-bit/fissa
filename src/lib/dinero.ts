export const formatoPesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export function pesos(n: number | { toString(): string }): string {
  return formatoPesos.format(Number(n.toString()));
}

// ── Importe con letra (para la representación impresa): 1,234.50 → «MIL DOSCIENTOS TREINTA Y CUATRO PESOS 50/100 M.N.»
const UNIDADES = ["", "UN", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE", "DIEZ", "ONCE", "DOCE", "TRECE",
  "CATORCE", "QUINCE", "DIECISÉIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE", "VEINTE", "VEINTIUN", "VEINTIDÓS", "VEINTITRÉS",
  "VEINTICUATRO", "VEINTICINCO", "VEINTISÉIS", "VEINTISIETE", "VEINTIOCHO", "VEINTINUEVE"];
const DECENAS = ["", "", "", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"];
const CENTENAS = ["", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS", "SEISCIENTOS", "SETECIENTOS",
  "OCHOCIENTOS", "NOVECIENTOS"];

function menorQueMil(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "CIEN";
  const c = Math.floor(n / 100);
  const resto = n % 100;
  let texto = "";
  if (resto < 30) texto = UNIDADES[resto];
  else texto = DECENAS[Math.floor(resto / 10)] + (resto % 10 ? ` Y ${UNIDADES[resto % 10]}` : "");
  return [CENTENAS[c], texto].filter(Boolean).join(" ");
}

export function numeroConLetra(n: number): string {
  if (n === 0) return "CERO";
  const millones = Math.floor(n / 1_000_000);
  const miles = Math.floor((n % 1_000_000) / 1000);
  const resto = n % 1000;
  const partes: string[] = [];
  if (millones) partes.push(millones === 1 ? "UN MILLÓN" : `${numeroConLetra(millones)} MILLONES`);
  if (miles) partes.push(miles === 1 ? "MIL" : `${menorQueMil(miles)} MIL`);
  if (resto) partes.push(menorQueMil(resto));
  return partes.join(" ");
}

export function importeConLetra(total: number): string {
  const centavos = Math.round(total * 100);
  const enteros = Math.floor(centavos / 100);
  const frase = numeroConLetra(enteros);
  // «UN MILLÓN DE PESOS», «DOS MILLONES DE PESOS», pero «UN MILLÓN CIEN PESOS»
  const de = enteros >= 1_000_000 && enteros % 1_000_000 === 0 ? " DE" : "";
  return `${frase}${de} ${enteros === 1 ? "PESO" : "PESOS"} ${String(centavos % 100).padStart(2, "0")}/100 M.N.`;
}
