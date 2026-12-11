// Las notas del catálogo maestro son para quien lo revisa: traen claves y unidades del SAT.
// Al profesional se le muestran sin esas frases (Fissa ya pone la clave y la unidad).
const CON_CLAVES = /\b\d{8}\b|\b(?:XBX|H87|E48|XPK|KGM|XTU|ACT)\b|\b(?:sub)?claves?\b|\bfila \d+/i;
/** Punto y seguido, sin cortar abreviaturas como «arts. 1», «fr. XIV» o «S.A. de C.V.». */
const FIN_DE_FRASE = /(?<!\b(?:arts?|frs?|incs?|núm|ej))\.\s+(?=[A-ZÁÉÍÓÚ0-9])/;
/** «Ficha técnica.» sola no le dice nada a quien factura. */
const VACIA = /^ficha técnica(?: o descripción del artículo)?\.?$/i;

export function notaParaProfesional(nota: string | null | undefined): string | null {
  if (!nota) return null;
  const frases = nota.split(FIN_DE_FRASE).filter((f) => !CON_CLAVES.test(f) && !VACIA.test(f.trim()));
  const limpia = frases.map((f) => (f.endsWith(".") ? f : `${f}.`)).join(" ").trim();
  return limpia || null;
}
