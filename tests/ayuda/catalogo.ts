import { readFileSync } from "node:fs";
import { crearIndice } from "@/lib/catalogo/indice";
import type { ArchivoCatalogo } from "@/lib/catalogo/esquema";
import type { Conocido, Contexto } from "@/lib/compras/identificar";
import { buscarClave, claveVigente, sugerirClaves } from "@/lib/sat/claves";

export const archivo = JSON.parse(readFileSync("data/catalogo-fiscal/Fissa_catalogo_v1.json", "utf8")) as ArchivoCatalogo;
export const indice = crearIndice(archivo.edicion, archivo.datos);

export function contexto(conocidos: { proveedor?: Record<string, Conocido>; gtin?: Record<string, Conocido> } = {}): Contexto {
  return {
    indice,
    claveVigente,
    descripcionClave: (c) => buscarClave(c)?.descripcion ?? null,
    sugerirClaves: (texto, ambito) => sugerirClaves(texto, { ambito, limite: 8 }),
    porProveedor: (llave) => conocidos.proveedor?.[llave],
    porGtin: (g) => conocidos.gtin?.[g],
  };
}
