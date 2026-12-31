// Catálogo c_ClaveProdServ del SAT (data/sat/claves-productos.txt) y c_ClaveUnidad (data/sat/unidades.json).
// El SAT marca qué claves no reciben el estímulo de la región fronteriza: esas van al 16% aunque haya aviso.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import unidadesSat from "../../../data/sat/unidades.json";

export type ClaveProducto = { clave: string; descripcion: string; estimuloFronterizo: boolean; sinonimos?: string };

/** De dónde sale la copia local del catálogo: se guarda con cada decisión que la usa. */
export const CATALOGO_SAT = { origen: "SAT · catCFDI_V_4_20261204.xls (c_ClaveProdServ)", revision: "20261204", fecha: "2026-12-04" } as const;

let indice: Map<string, ClaveProducto> | undefined;

function cargar(): Map<string, ClaveProducto> {
  if (indice) return indice;
  const texto = readFileSync(join(process.cwd(), "data", "sat", "claves-productos.txt"), "utf8");
  indice = new Map();
  for (const linea of texto.split("\n")) {
    if (!linea || linea.startsWith("#")) continue;
    const [clave, estimulo, descripcion] = linea.split("|");
    indice.set(clave, { clave, descripcion, estimuloFronterizo: estimulo !== "0" });
  }
  // «Palabras similares» del mismo catálogo: ayudan a reconocer sinónimos, nunca deciden la clave
  const similares = readFileSync(join(process.cwd(), "data", "sat", "claves-sinonimos.txt"), "utf8");
  for (const linea of similares.split("\n")) {
    if (!linea || linea.startsWith("#")) continue;
    const corte = linea.indexOf("|");
    const c = indice.get(linea.slice(0, corte));
    if (c) c.sinonimos = linea.slice(corte + 1);
  }
  return indice;
}

export function buscarClave(clave: string | null | undefined): ClaveProducto | null {
  if (!clave || !/^\d{8}$/.test(clave)) return null;
  return cargar().get(clave) ?? null;
}

/** Todas las claves, para quien necesite recorrerlas (sugerencias en palabras). */
export function recorrerClaves(): IterableIterator<ClaveProducto> {
  return cargar().values();
}

function plano(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Que la clave exista en la copia local del catálogo y no sea la genérica «No existe en el catálogo». */
export function claveVigente(clave: string | null | undefined): boolean {
  return Boolean(clave && clave !== "01010101" && buscarClave(clave));
}

/** Búsqueda por palabras (descripción y palabras similares del SAT); solo propone, nunca decide. */
export function buscarClaves(consulta: string, limite = 15): ClaveProducto[] {
  const q = consulta.trim();
  if (/^\d{8}$/.test(q)) return [buscarClave(q)].filter((c): c is ClaveProducto => c !== null);
  const palabras = plano(q).split(/\s+/).filter((p) => p.length >= 3);
  if (palabras.length === 0) return [];
  const resultado: ClaveProducto[] = [];
  for (const c of cargar().values()) {
    if (c.clave === "01010101") continue;
    const d = plano(c.descripcion + " " + (c.sinonimos ?? ""));
    if (palabras.every((p) => d.includes(p))) {
      resultado.push(c);
      if (resultado.length >= limite) break;
    }
  }
  return resultado;
}

// ───────── Sugerencias ordenadas (para elegir la clave de un producto) ─────────

/** `completa`: todas las palabras coinciden. `fuerte`: alguna palabra larga (6 letras o más) es idéntica a una de la descripción. */
export type Sugerencia = { clave: string; descripcion: string; completa: boolean; fuerte: boolean };

/** Palabras que no ayudan a encontrar un producto. */
const VACIAS = new Set(
  "de del la las el los lo para con sin por que una uno unos unas al en y o u a e mas muy tipo marca uso pieza piezas caja cajas paquete paquetes frasco tubo sobre sobres gr grs kg mg ml lt cm mm pza pzas c/u producto productos articulo articulos accesorio accesorios material otro otros varios nuevo".split(" "),
);
/** Formas farmacéuticas: no ayudan a encontrar el principio activo. */
const FORMAS = new Set(
  "crema cremas pomada pomadas unguento gel tableta tabletas capsula capsulas jarabe suspension solucion gotas inyectable ampolleta ampolletas spray aerosol parche parches ovulos supositorios polvo grageas comprimidos locion oftalmica oral topica topico frasco medicamento medicina generico".split(" "),
);
/** Segmentos del SAT donde suelen estar los productos que venden los profesionales de la salud. */
const SALUD = ["42", "51", "53", "50", "41", "46", "60", "52"];

type Palabras = { desc: string[]; sin: string[]; n: number; veterinario: boolean };
let palabras: Map<string, Palabras> | undefined;
function palabrasDe(c: ClaveProducto): Palabras {
  palabras ??= new Map();
  let p = palabras.get(c.clave);
  if (!p) {
    const partir = (t: string) => plano(t).replace(/[^a-z0-9ñ]+/g, " ").split(" ").filter(Boolean);
    const desc = partir(c.descripcion);
    // También palabras juntas («corta uñas» ↔ «cortaúñas», «cubre bocas» ↔ «cubrebocas»)
    const juntas = desc.slice(1).map((d, i) => desc[i] + d).filter((j) => j.length >= 8);
    p = { desc: [...desc, ...juntas], n: desc.length, sin: partir(c.sinonimos ?? ""), veterinario: /veterinari/.test(plano(c.descripcion)) };
    palabras.set(c.clave, p);
  }
  return p;
}

/** Palabras de búsqueda: sin acentos, sin números ni medidas, de 3 letras o más. */
export function palabrasDeBusqueda(consulta: string): string[] {
  const base = plano(consulta)
    .replace(/[^a-z0-9ñ]+/g, " ")
    .split(" ")
    .flatMap((p) => (EQUIVALENTES[p] ? EQUIVALENTES[p].split(" ") : [p]));
  return [...new Set(base.filter((p) => p.length >= 3 && !VACIAS.has(p) && !/\d/.test(p)))];
}

/** Singular sencillo: «vendas» → «venda», «pañales» → «pañal», «lápices» → «lápiz». */
function singular(p: string): string {
  if (p.length > 4 && p.endsWith("ces")) return p.slice(0, -3) + "z";
  if (p.length > 4 && /[^aeiou]es$/.test(p)) return p.slice(0, -2);
  if (p.length > 3 && p.endsWith("s")) return p.slice(0, -1);
  return p;
}
/** Qué tan bien coincide una palabra buscada con una palabra del catálogo (0 = nada). */
function coincide(buscada: string, delCatalogo: string): number {
  if (buscada === delCatalogo) return 3;
  const a = singular(buscada);
  const b = singular(delCatalogo);
  if (a === b) return 3;
  if (a.length >= 5 && b.startsWith(a)) return 2; // «ortoped» → «ortopédicos»
  if (b.length >= 5 && a.startsWith(b) && a.length - b.length <= 3) return 1.5;
  let comun = 0;
  while (comun < a.length && a[comun] === b[comun]) comun++;
  return comun >= 6 ? 1 : 0; // «protector» ↔ «protección», «ortopédico» ↔ «ortopedia»
}

/** Nombres comunes en México que el catálogo del SAT dice de otra forma. */
const EQUIVALENTES: Record<string, string> = {
  glucometro: "medidores glucosa",
  coban: "vendas compresion",
  kinesio: "cintas adherentes medicas",
  kinesiotape: "cintas adherentes medicas",
  micropore: "cintas adherentes",
  curita: "vendajes",
  curitas: "vendajes",
  baumanometro: "tensiometros",
  oximetro: "oximetros pulso",
  bloqueador: "proteccion solar",
  termometro: "termometros medico",
  termometros: "termometros medico",
  pupilentes: "lentes contacto",
  cubrebocas: "mascaras quirurgicas",
  // Medicinas que en México se piden con otro nombre que el del catálogo del SAT
  paracetamol: "acetaminofen",
  aspirina: "acido acetilsalicilico",
  ciprofloxacino: "ciprofloxacina",
  amlodipino: "amlodipina",
  butilhioscina: "butilbromuro hioscina",
};

/**
 * Claves de producto ordenadas por parecido con lo que escribió el profesional (descripción y palabras
 * similares del SAT). `ambito` limita a un segmento o clase (por ejemplo «51», medicamentos). Las
 * claves de servicio (segmentos 70 a 95) y la genérica 01010101 no se proponen. Solo propone: la
 * clave la elige el profesional.
 */
export function sugerirClaves(consulta: string, o: { ambito?: string; limite?: number } = {}): Sugerencia[] {
  const limite = o.limite ?? 8;
  const q = consulta.trim();
  if (/^\d{8}$/.test(q)) {
    const c = buscarClave(q);
    return c && !/^[789]/.test(c.clave) && c.clave !== "01010101" && (!o.ambito || c.clave.startsWith(o.ambito)) ? [{ clave: c.clave, descripcion: c.descripcion, completa: true, fuerte: true }] : [];
  }
  let buscadas = palabrasDeBusqueda(q);
  if (o.ambito?.startsWith("51")) {
    // En medicamentos cuenta el principio activo, no la forma («crema», «tabletas»…)
    const activas = buscadas.filter((p) => !FORMAS.has(p));
    if (activas.length) buscadas = activas;
  }
  if (!buscadas.length) return [];
  const frase = buscadas.join(" ");
  const paraAnimales = buscadas.some((b) => /^(veterinari|mascota|perro|gato|animal)/.test(b));
  const hallazgos: { c: ClaveProducto; puntos: number; completa: boolean; fuerte: boolean }[] = [];
  for (const c of cargar().values()) {
    if (c.clave === "01010101" || /^[789]/.test(c.clave)) continue;
    if (o.ambito && !c.clave.startsWith(o.ambito)) continue;
    const p = palabrasDe(c);
    let puntos = 0;
    let encontradas = 0;
    let bien = 0;
    let fuerte = false;
    for (const b of buscadas) {
      let mejor = 0;
      for (const d of p.desc) mejor = Math.max(mejor, coincide(b, d));
      if (mejor === 3 && b.length >= 6) fuerte = true;
      if (mejor < 3) for (const s of p.sin) mejor = Math.max(mejor, coincide(b, s) * 0.8);
      if (mejor > 0) encontradas++;
      if (mejor >= 2) bien++;
      puntos += mejor;
    }
    if (!encontradas) continue;
    const completa = bien === buscadas.length; // cada palabra coincide de verdad, no solo por un pedazo
    if (completa) puntos += 2 * buscadas.length;
    if (plano(c.descripcion).includes(frase)) puntos += 2;
    if (SALUD.includes(c.clave.slice(0, 2))) puntos += 1.5;
    if (c.clave.endsWith("00")) puntos -= 0.5; // mejor la clave específica que la clase
    if (p.veterinario && !paraAnimales) puntos -= 2; // lo de uso veterinario, solo si se pide
    puntos -= p.n * 0.05; // descripciones cortas: más directas
    // «Coincide» solo si la descripción no agrega mucho más (una combinación de sustancias no coincide)
    if (fuerte && p.n > buscadas.length + 3) fuerte = false;
    hallazgos.push({ c, puntos, completa, fuerte });
  }
  hallazgos.sort((a, b) => b.puntos - a.puntos || a.c.clave.localeCompare(b.c.clave));
  // Lo que queda muy por debajo del mejor resultado es ruido («onda corta» al buscar «cortaúñas»)
  const tope = hallazgos[0]?.puntos ?? 0;
  return hallazgos.filter((h, i) => i < 3 || h.puntos >= tope * 0.5).slice(0, limite).map((h) => ({ clave: h.c.clave, descripcion: h.c.descripcion, completa: h.completa, fuerte: h.fuerte }));
}

export const UNIDADES = unidadesSat.unidades as Record<string, string>;

/** Unidades que se ofrecen (reglas «unidad-servicio» y «unidad-producto»). */
export const UNIDADES_SERVICIO = ["E48"] as const;
export const UNIDADES_PRODUCTO = ["H87", "PR", "XBX", "XPK", "KGM", "XTU"] as const;
