// Excel del catálogo → datos del JSON. Lee cada pestaña por sus encabezados técnicos (las propiedades
// de cada colección del JSON), sin depender de colores ni de posiciones. Las celdas son datos:
// ninguna fórmula se calcula ni se copia (una fórmula en una columna técnica es un error), los
// enlaces no se abren y las columnas calculadas, Inicio y Personal no se leen.
import { unzipSync, strFromU8 } from "fflate";
import { COLECCIONES, ESQUEMA, type ArchivoCatalogo, type Coleccion, type DatosCatalogo } from "./esquema";
import type { Problema } from "./validar-archivo";

type Celda = { valor: string | number | boolean | null; formula: boolean };
type Hoja = Map<number, Map<number, Celda>>; // fila → columna → celda

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function texto(x: string): string {
  return x.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENTIDADES[e] ?? m),
  );
}
/** Elementos <nombre> con o sin prefijo de espacio de nombres (x:c, c…). */
function elementos(xml: string, nombre: string): { attrs: string; cuerpo: string }[] {
  const re = new RegExp(`<(?:[\\w.-]+:)?${nombre}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:[\\w.-]+:)?${nombre}>)`, "g");
  return [...xml.matchAll(re)].map((m) => ({ attrs: m[1] ?? "", cuerpo: m[2] ?? "" }));
}
function atributo(attrs: string, nombre: string): string | null {
  const m = attrs.match(new RegExp(`(?:^|\\s)(?:[\\w.-]+:)?${nombre}="([^"]*)"`));
  return m ? texto(m[1]) : null;
}
/** Texto de <t>, juntando los tramos de texto enriquecido (<r><t>…</t></r>). */
function textoDe(cuerpo: string): string {
  return elementos(cuerpo, "t").map((t) => texto(t.cuerpo)).join("");
}
function columna(ref: string): number {
  const letras = ref.match(/^[A-Z]+/)?.[0] ?? "";
  return [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0);
}

export function leerLibro(contenido: Uint8Array): Map<string, Hoja> {
  const zip = unzipSync(contenido, { filter: (f) => f.name.startsWith("xl/") && f.name.endsWith(".xml") || f.name.endsWith(".rels") });
  const leer = (ruta: string) => {
    const f = zip[ruta.replace(/^\//, "")];
    return f ? strFromU8(f) : null;
  };
  const libro = leer("xl/workbook.xml");
  if (!libro) throw new Error("No es un libro de Excel (.xlsx): falta xl/workbook.xml.");
  const relaciones = new Map(
    elementos(leer("xl/_rels/workbook.xml.rels") ?? "", "Relationship").map((r) => [atributo(r.attrs, "Id")!, atributo(r.attrs, "Target")!]),
  );
  const compartidas = elementos(leer("xl/sharedStrings.xml") ?? "", "si").map((si) => textoDe(si.cuerpo));

  const hojas = new Map<string, Hoja>();
  for (const s of elementos(libro, "sheet")) {
    const nombre = atributo(s.attrs, "name");
    const destino = relaciones.get(atributo(s.attrs, "id") ?? "");
    if (!nombre || !destino) continue;
    const xml = leer(destino.startsWith("/") ? destino : `xl/${destino}`);
    if (!xml) continue;
    const hoja: Hoja = new Map();
    for (const fila of elementos(xml, "row")) {
      const n = Number(atributo(fila.attrs, "r"));
      const celdas = new Map<number, Celda>();
      for (const c of elementos(fila.cuerpo, "c")) {
        const ref = atributo(c.attrs, "r") ?? "";
        const tipo = atributo(c.attrs, "t");
        const formula = elementos(c.cuerpo, "f").length > 0;
        const v = elementos(c.cuerpo, "v")[0];
        let valor: Celda["valor"] = null;
        if (tipo === "s") valor = v ? (compartidas[Number(v.cuerpo)] ?? null) : null;
        else if (tipo === "inlineStr") valor = textoDe(elementos(c.cuerpo, "is")[0]?.cuerpo ?? "");
        else if (tipo === "str") valor = v ? texto(v.cuerpo) : null;
        else if (tipo === "b") valor = v ? v.cuerpo === "1" : null;
        else if (tipo === "e") valor = v ? `#ERROR ${texto(v.cuerpo)}` : null;
        else valor = v && v.cuerpo !== "" ? Number(v.cuerpo) : null;
        if (valor === "") valor = null;
        celdas.set(columna(ref), { valor, formula });
      }
      hoja.set(n, celdas);
    }
    hojas.set(nombre, hoja);
  }
  return hojas;
}

/** Datos de las 9 colecciones a partir del Excel. Si hay errores, `datos` es null. */
export function excelADatos(contenido: Uint8Array): { datos: DatosCatalogo | null; errores: Problema[] } {
  const errores: Problema[] = [];
  const hojas = leerLibro(contenido);
  const datos: Partial<DatosCatalogo> = {};

  for (const col of COLECCIONES) {
    const hoja = hojas.get(col);
    if (!hoja) {
      errores.push({ hoja: col, id: null, campo: null, mensaje: "Falta la pestaña." });
      continue;
    }
    const campos = ESQUEMA[col].campos;
    const nombres = campos.map((c) => c.nombre);
    // Fila de encabezados: la primera que contiene todos los encabezados técnicos.
    const filas = [...hoja.keys()].sort((a, b) => a - b);
    let encabezado: number | null = null;
    const posicion = new Map<string, number>();
    for (const f of filas) {
      const textos = [...hoja.get(f)!.entries()].filter(([, c]) => typeof c.valor === "string");
      if (nombres.every((n) => textos.some(([, c]) => c.valor === n))) {
        encabezado = f;
        for (const n of nombres) {
          const repetidas = textos.filter(([, c]) => c.valor === n);
          if (repetidas.length > 1) errores.push({ hoja: col, id: `fila ${f}`, campo: n, mensaje: "Encabezado técnico repetido." });
          posicion.set(n, repetidas[0][0]);
        }
        break;
      }
    }
    if (encabezado === null) {
      const primera = hoja.get(filas[0]) ?? new Map();
      const presentes = new Set([...primera.values()].map((c) => c.valor));
      const faltan = nombres.filter((n) => !presentes.has(n));
      errores.push({ hoja: col, id: null, campo: faltan.join(", "), mensaje: "No encontré la fila de encabezados técnicos; faltan estos." });
      continue;
    }

    const registros: Record<string, unknown>[] = [];
    for (const f of filas.filter((x) => x > encabezado)) {
      const celdas = hoja.get(f)!;
      const valores = campos.map((c) => celdas.get(posicion.get(c.nombre)!) ?? { valor: null, formula: false });
      if (valores.every((v) => v.valor === null && !v.formula)) continue; // fila vacía
      const registro: Record<string, unknown> = {};
      const id = `fila ${f}`;
      campos.forEach((c, i) => {
        const celda = valores[i];
        if (celda.formula) {
          errores.push({ hoja: col, id, campo: c.nombre, mensaje: "La celda tiene una fórmula: en las columnas técnicas solo van datos." });
          return;
        }
        let v = celda.valor;
        if (typeof v === "boolean") {
          errores.push({ hoja: col, id, campo: c.nombre, mensaje: "Valor VERDADERO/FALSO no admitido." });
          return;
        }
        if (c.tipo === "texto" && typeof v === "number") v = Number.isInteger(v) ? String(v) : String(v);
        if (c.tipo !== "texto" && typeof v === "string") {
          const n = Number(v.trim());
          if (v.trim() !== "" && Number.isFinite(n)) v = n;
        }
        registro[c.nombre] = v;
      });
      registros.push(registro);
    }
    (datos as Record<string, unknown>)[col] = registros;
  }
  return errores.length ? { datos: null, errores } : { datos: datos as DatosCatalogo, errores };
}

/** Arma el archivo completo: los conteos salen de los datos (son el control de la edición). */
export function armarArchivo(
  datos: DatosCatalogo,
  meta: { version_esquema: number; edicion: string; revision_origen: string; publicacion: string },
): ArchivoCatalogo {
  const conteos = Object.fromEntries(COLECCIONES.map((c) => [c, datos[c].length])) as Record<Coleccion, number>;
  return { ...meta, conteos, datos };
}
