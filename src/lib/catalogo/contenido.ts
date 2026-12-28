// Contenido canónico de una edición: misma información → misma huella, sin importar el orden de las
// filas ni de las propiedades. Sirve para que importar dos veces lo mismo no cambie nada y para
// mostrar las diferencias entre ediciones antes de publicar.
import { createHash } from "node:crypto";
import { COLECCIONES, ESQUEMA, llaveDe, type ArchivoCatalogo, type Coleccion, type DatosCatalogo } from "./esquema";

function ordenar(col: Coleccion, lista: readonly object[]): Record<string, unknown>[] {
  const campos = ESQUEMA[col].campos.map((c) => c.nombre);
  return [...(lista as Record<string, unknown>[])]
    .map((r) => Object.fromEntries(campos.map((c) => [c, r[c] ?? null])))
    .sort((a, b) => (llaveDe(col, a) < llaveDe(col, b) ? -1 : llaveDe(col, a) > llaveDe(col, b) ? 1 : 0));
}

export function datosCanonicos(datos: DatosCatalogo): Record<Coleccion, Record<string, unknown>[]> {
  return Object.fromEntries(COLECCIONES.map((c) => [c, ordenar(c, datos[c])])) as Record<Coleccion, Record<string, unknown>[]>;
}

export function calcularHuella(a: Pick<ArchivoCatalogo, "version_esquema" | "edicion" | "revision_origen" | "publicacion" | "datos">): string {
  const canonico = {
    version_esquema: a.version_esquema,
    edicion: a.edicion,
    revision_origen: a.revision_origen,
    publicacion: a.publicacion,
    datos: datosCanonicos(a.datos),
  };
  return createHash("sha256").update(JSON.stringify(canonico)).digest("hex");
}

export type Cambio = { id: string; campos: { campo: string; antes: unknown; despues: unknown }[] };
export type DiferenciasColeccion = { agregados: string[]; quitados: string[]; cambiados: Cambio[] };
export type Diferencias = { colecciones: Partial<Record<Coleccion, DiferenciasColeccion>>; total: number };

/** Qué cambia de `antes` a `despues`, por colección, ID y campo. */
export function diferencias(antes: DatosCatalogo, despues: DatosCatalogo): Diferencias {
  const colecciones: Diferencias["colecciones"] = {};
  let total = 0;
  for (const col of COLECCIONES) {
    const a = new Map(ordenar(col, antes[col]).map((r) => [llaveDe(col, r), r]));
    const b = new Map(ordenar(col, despues[col]).map((r) => [llaveDe(col, r), r]));
    const d: DiferenciasColeccion = { agregados: [], quitados: [], cambiados: [] };
    for (const id of b.keys()) if (!a.has(id)) d.agregados.push(id);
    for (const id of a.keys()) if (!b.has(id)) d.quitados.push(id);
    for (const [id, ra] of a) {
      const rb = b.get(id);
      if (!rb) continue;
      const campos = Object.keys(ra)
        .filter((k) => JSON.stringify(ra[k]) !== JSON.stringify(rb[k]))
        .map((k) => ({ campo: k, antes: ra[k], despues: rb[k] }));
      if (campos.length) d.cambiados.push({ id, campos });
    }
    const n = d.agregados.length + d.quitados.length + d.cambiados.length;
    if (n) colecciones[col] = d;
    total += n;
  }
  return { colecciones, total };
}

export function diferenciasATexto(d: Diferencias): string[] {
  if (d.total === 0) return ["Sin diferencias."];
  const lineas: string[] = [];
  for (const [col, x] of Object.entries(d.colecciones)) {
    for (const id of x.agregados) lineas.push(`+ ${col} › ${id}`);
    for (const id of x.quitados) lineas.push(`- ${col} › ${id}`);
    for (const c of x.cambiados) {
      for (const f of c.campos) lineas.push(`~ ${col} › ${c.id} › ${f.campo}: ${JSON.stringify(f.antes)} → ${JSON.stringify(f.despues)}`);
    }
  }
  return lineas;
}
