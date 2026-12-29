// Iniciales para el avatar cuando no hay foto: hasta dos, de la primera y la última palabra con letras.
const MENORES = new Set(["de", "del", "la", "las", "los", "y", "e", "da", "dos", "van", "von"]);

export function iniciales(nombre: string): string {
  const palabras = nombre
    .trim()
    .split(/\s+/)
    .map((p) => p.replace(/[^\p{L}]/gu, ""))
    .filter((p) => p && !MENORES.has(p.toLowerCase()));
  if (palabras.length === 0) return "?";
  const primera = palabras[0][0];
  const ultima = palabras.length > 1 ? palabras[palabras.length - 1][0] : "";
  return (primera + ultima).toLocaleUpperCase("es-MX");
}

/** El primer nombre, para saludar («Hola, Ana»). */
export function nombreCorto(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? nombre;
}
