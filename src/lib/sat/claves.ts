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

export const UNIDADES = unidadesSat.unidades as Record<string, string>;

/** Unidades que se ofrecen (reglas «unidad-servicio» y «unidad-producto»). */
export const UNIDADES_SERVICIO = ["E48"] as const;
export const UNIDADES_PRODUCTO = ["H87", "PR", "XBX", "XPK", "KGM", "XTU"] as const;
