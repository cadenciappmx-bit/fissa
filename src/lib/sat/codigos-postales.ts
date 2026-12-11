// Búsqueda de códigos postales en el catálogo c_CodigoPostal del SAT (data/sat/codigos-postales.txt).
// La franja fronteriza viene del propio SAT: es la misma marca con la que valida el estímulo del 8%.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import catalogos from "../../../data/sat/catalogos.json";

export type Franja = "NORTE" | "SUR";

export type CodigoPostal = {
  cp: string;
  estado: string; // clave SAT, p. ej. BCN
  estadoNombre: string;
  municipio: string | null; // clave SAT de 3 dígitos; el SAT no la trae para todos los CP
  municipioNombre: string | null;
  franja: Franja | null;
};

const ESTADOS = catalogos.estados as Record<string, string>;
const MUNICIPIOS = catalogos.municipios as Record<string, string>;

let indice: Map<string, string> | undefined;

function cargar(): Map<string, string> {
  if (indice) return indice;
  const texto = readFileSync(join(process.cwd(), "data", "sat", "codigos-postales.txt"), "utf8");
  indice = new Map();
  for (const linea of texto.split("\n")) {
    if (!linea || linea.startsWith("#")) continue;
    indice.set(linea.slice(0, 5), linea.slice(6));
  }
  return indice;
}

export function esCodigoPostal(cp: string): boolean {
  return /^\d{5}$/.test(cp);
}

export function buscarCodigoPostal(cp: string): CodigoPostal | null {
  const limpio = cp.trim();
  if (!esCodigoPostal(limpio)) return null;
  const datos = cargar().get(limpio);
  if (!datos) return null;
  const [estado, municipio, franja] = datos.split("|");
  const nombreMunicipio = municipio ? (MUNICIPIOS[`${estado}-${municipio}`]?.trim() ?? null) : null;
  return {
    cp: limpio,
    estado,
    estadoNombre: ESTADOS[estado] ?? estado,
    municipio: municipio || null,
    municipioNombre: nombreMunicipio,
    franja: franja === "1" ? "NORTE" : franja === "2" ? "SUR" : null,
  };
}

export const FUENTE_CODIGOS_POSTALES = catalogos.fuente;
