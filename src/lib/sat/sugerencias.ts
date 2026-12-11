// Para que nadie tenga que saberse una clave del SAT:
// - Si el catálogo dice «Según medicamento/artículo…», se pregunta en palabras («¿Qué medicina es?»).
// - Si vende algo nuevo, escribe su nombre y Fissa propone cómo lo registra el SAT y qué IVA lleva.
import variantes from "../../../data/catalogo-fiscal/variantes.json";
import { buscarClave, recorrerClaves, UNIDADES, UNIDADES_PRODUCTO, type ClaveProducto } from "./claves";

export type OpcionVariante = { nombre: string; detalle: string; clave: string; unidad: string };
export type Variante = {
  pregunta: string;
  ejemplo: string;
  prefijos: string[];
  excluir?: string[];
  opciones: OpcionVariante[];
};

const VARIANTES = variantes.conceptos as Record<string, Variante>;

/** Opciones en palabras para un concepto del catálogo maestro que dice «Según …». */
export function varianteDe(conceptoMaestro: string | null | undefined): Variante | null {
  return (conceptoMaestro && VARIANTES[conceptoMaestro]) || null;
}

export function todasLasVariantes(): Record<string, Variante> {
  return VARIANTES;
}

export function claveDentroDe(clave: string, v: Pick<Variante, "prefijos" | "excluir"> | null): boolean {
  if (!v) return true;
  return v.prefijos.some((p) => clave.startsWith(p)) && !(v.excluir ?? []).some((p) => clave.startsWith(p));
}

/** Unidades que se le ofrecen a un producto, en palabras. */
export const UNIDADES_EN_PALABRAS: Record<(typeof UNIDADES_PRODUCTO)[number], string> = {
  H87: "Pieza",
  PR: "Par",
  XBX: "Caja",
  XPK: "Paquete",
  KGM: "Kilo",
  XTU: "Tubo",
};

export function nombreUnidad(clave: string | null | undefined): string {
  if (!clave) return "";
  if (clave === "E48") return "Servicio";
  return UNIDADES_EN_PALABRAS[clave as keyof typeof UNIDADES_EN_PALABRAS] ?? UNIDADES[clave] ?? clave;
}

// ——— Búsqueda en palabras ———

const VACIAS = new Set(["de", "del", "la", "las", "el", "los", "para", "con", "sin", "y", "o", "en", "un", "una", "unos", "unas", "por", "a", "al", "e", "u"]);

/** Cómo le dice la gente vs. cómo lo escribe el SAT. */
const SINONIMOS: Record<string, string> = {
  platano: "banano",
  jitomate: "tomate",
  avena: "cereal",
  granola: "cereal",
  almendra: "nuez semilla",
  almendras: "nuez semilla",
  nueces: "nuez semilla",
  cacahuate: "nuez semilla",
  cacahuates: "nuez semilla",
  paracetamol: "acetaminofen",
  andadera: "andador",
  collarin: "collar cervical",
  rodillera: "abrazadera rodilla",
  tobillera: "ortopedico tobillo",
  munequera: "ortopedico muneca",
  codera: "ortopedico codo",
  pomada: "unguento",
  multivitaminico: "vitaminico",
  vitamina: "vitaminico",
  vitaminas: "vitaminico",
  malteada: "suplemento",
  lentes: "anteojos",
  gafas: "anteojos",
  cubrebocas: "mascara",
  tapabocas: "mascara",
  antibacterial: "desinfectante mano",
  sanitizante: "desinfectante mano",
  curita: "vendaje",
  curitas: "vendaje",
  venda: "vendaje",
  calceta: "media",
  calcetas: "media",
};

/** Palabras que delatan una clave de quirófano, laboratorio o veterinaria: se bajan en la lista. */
const LEJANAS = ["implante", "quirurgic", "cirugia", "mortem", "veterinari", "odontolog", "endoscop", "forraje", "ensayo", "laboratorio", "industrial", "periodoncia"];

/** Familias que más vende un profesional de la salud: se suben en la lista. */
const SEGMENTOS_PREFERIDOS: Record<string, number> = { "51": 3, "42": 3, "50": 2, "53": 2, "46": 1, "85": 1, "41": 0.5, "60": 0.5, "52": 0.5 };
/** Animales vivos, plantas, minerales, maquinaria: casi nunca son lo que se busca. */
const SEGMENTOS_LEJANOS = new Set(["10", "11", "12", "13", "15", "20", "21", "22", "23", "24", "25", "26", "27", "70", "71", "72", "73"]);

function plano(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function raiz(palabra: string): string {
  return palabra.length > 3 && palabra.endsWith("s") ? palabra.slice(0, -1) : palabra;
}

export function palabrasDe(texto: string): string[] {
  return plano(texto)
    .split(/[^a-z0-9ñ]+/)
    .filter((p) => p.length >= 2 && !VACIAS.has(p))
    .flatMap((p) => (SINONIMOS[p] ?? p).split(" "))
    .map(raiz);
}

function prefijoComun(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

/** Qué tan bien una palabra buscada coincide con una palabra de la descripción (0 = nada). */
function coincide(buscada: string, d: string): number {
  if (buscada === d) return 3;
  if (d.startsWith(buscada) && buscada.length >= 3) return 2;
  const comun = prefijoComun(buscada, d);
  if (comun >= 6 && comun >= Math.max(buscada.length, d.length) - 2) return 2;
  if (buscada.length >= 4 && d.includes(buscada)) return 1;
  return 0;
}

export type Sugerencia = ClaveProducto & { puntos: number };

let indicePalabras: { c: ClaveProducto; palabras: string[] }[] | undefined;
function conPalabras() {
  indicePalabras ??= [...recorrerClaves()].filter((c) => c.clave !== "01010101").map((c) => ({ c, palabras: palabrasDe(c.descripcion) }));
  return indicePalabras;
}

/**
 * Las claves del SAT que mejor coinciden con lo que escribió, en orden.
 * `dentro` limita a ciertas familias (por ejemplo, solo medicinas para «Medicina de patente»).
 */
export function sugerirClaves(
  texto: string,
  { limite = 8, dentro = null, soloProductos = false }: { limite?: number; dentro?: Pick<Variante, "prefijos" | "excluir"> | null; soloProductos?: boolean } = {},
): Sugerencia[] {
  const q = texto.trim();
  if (/^\d{8}$/.test(q)) {
    const c = buscarClave(q);
    return c && claveDentroDe(c.clave, dentro) ? [{ ...c, puntos: 99 }] : [];
  }
  const buscadas = [...new Set(palabrasDe(q))].filter((p) => p.length >= 3);
  if (buscadas.length === 0) return [];

  const resultado: Sugerencia[] = [];
  for (const { c, palabras } of conPalabras()) {
    if (dentro && !claveDentroDe(c.clave, dentro)) continue;
    const segmento = c.clave.slice(0, 2);
    if (soloProductos && Number(segmento) >= 70) continue;
    let puntos = 0;
    let encontradas = 0;
    for (const b of buscadas) {
      let mejor = 0;
      for (const d of palabras) mejor = Math.max(mejor, coincide(b, d));
      if (mejor > 0) encontradas++;
      puntos += mejor;
    }
    if (encontradas === 0) continue;
    // Que estén todas las palabras pesa más que cualquier otra cosa.
    puntos += encontradas === buscadas.length ? 10 : 0;
    if (palabras[0] && coincide(buscadas[0], palabras[0]) >= 2) puntos += 2;
    puntos += SEGMENTOS_PREFERIDOS[segmento] ?? 0;
    if (SEGMENTOS_LEJANOS.has(segmento)) puntos -= 4;
    if (LEJANAS.some((l) => palabras.some((d) => d.startsWith(l)))) puntos -= 3;
    // Las descripciones cortas suelen ser la clave general («Manzanas», «Plantillas para zapatos»).
    puntos -= Math.min(palabras.length, 12) * 0.15;
    resultado.push({ ...c, puntos });
  }
  resultado.sort((a, b) => b.puntos - a.puntos || a.descripcion.length - b.descripcion.length);
  // Lo que queda muy por debajo de la mejor coincidencia solo confunde (tornillos, retractores…).
  const mejor = resultado[0]?.puntos ?? 0;
  return resultado.filter((r) => r.puntos >= mejor - 6).slice(0, limite);
}

// ——— IVA sugerido para un producto nuevo ———

export type TipoProducto = "medicina" | "alimento" | "otro";

/**
 * Por la familia del SAT se adivina si es medicina (0%), alimento (0%) u otra cosa (16%).
 * Solo es una propuesta: el profesional la confirma en palabras.
 */
export function tipoSugerido(clave: string): TipoProducto {
  if (clave.startsWith("511919")) return "otro"; // suplementos alimenticios: 16%
  if (clave.startsWith("51")) return "medicina";
  if (clave.startsWith("50")) return "alimento";
  return "otro";
}

/** El 0% solo se permite si el SAT lo registra como medicina o alimento. */
export function tasaCeroPermitida(clave: string): boolean {
  return tipoSugerido(clave) !== "otro";
}

/** Unidad que se propone según la clave. */
export function unidadSugerida(clave: string, descripcion: string): (typeof UNIDADES_PRODUCTO)[number] {
  const d = plano(descripcion);
  if (/\b(plantilla|muleta|zapato|calceta|media|guante)s?\b/.test(d)) return "PR";
  if (clave.startsWith("51")) return /crema|unguento|gel|pomada/.test(d) ? "XTU" : "XBX";
  if (clave.startsWith("50") && /fruta|verdura|manzana|banano|tomate|carne|frijol|arroz|avena|azucar|harina/.test(d)) return "KGM";
  return "H87";
}

/** «Plantillas para zapatos» → nombre del producto tal cual; corta los «o …» largos del SAT. */
export function nombreDesdeSat(descripcion: string): string {
  const corto = descripcion.split(/ o (?:accesorios|productos|suministros)\b/i)[0].trim();
  return corto.charAt(0).toUpperCase() + corto.slice(1);
}
