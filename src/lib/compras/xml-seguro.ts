// Lector de XML mínimo y seguro para facturas de compra. No admite DTD, entidades declaradas ni
// referencias externas: solo las cinco entidades predefinidas y referencias numéricas. Resuelve los
// espacios de nombres por su URI (el prefijo puede ser cfdi:, otro o ninguno).

export type Nodo = {
  local: string; // nombre sin prefijo
  ns: string | null; // URI del espacio de nombres
  attrs: Map<string, string>; // atributos sin prefijo (los de CFDI no llevan prefijo)
  hijos: Nodo[];
};

export class ErrorXml extends Error {}

export const LIMITE_BYTES = 4_000_000;
const PREDEFINIDAS: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodificar(texto: string): string {
  return texto.replace(/&([^;\s]{1,10});/g, (_, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (!Number.isFinite(n) || n < 1 || n > 0x10ffff) throw new ErrorXml("Referencia de carácter no válida.");
      return String.fromCodePoint(n);
    }
    if (!(e in PREDEFINIDAS)) throw new ErrorXml("El XML usa entidades que no se admiten.");
    return PREDEFINIDAS[e];
  });
}

export function leerXml(entrada: string): Nodo {
  if (entrada.length > LIMITE_BYTES) throw new ErrorXml("El archivo pasa de 4 MB.");
  const xml = entrada.replace(/^\uFEFF/, "");
  if (/<!DOCTYPE|<!ENTITY|<!ELEMENT|<!ATTLIST/i.test(xml)) throw new ErrorXml("El XML trae una DTD o entidades: no se procesa por seguridad.");

  const pila: { nodo: Nodo; nombre: string; espacios: Map<string, string> }[] = [];
  let raiz: Nodo | null = null;
  let i = 0;
  const etiqueta = /<\/?([A-Za-z_][\w.\-]*(?::[A-Za-z_][\w.\-]*)?)((?:\s+[A-Za-z_][\w.\-:]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y;
  const atributo = /([A-Za-z_][\w.\-:]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/g;

  while (i < xml.length) {
    const lt = xml.indexOf("<", i);
    if (lt < 0) {
      if (xml.slice(i).trim()) throw new ErrorXml("Texto fuera del documento.");
      break;
    }
    const texto = xml.slice(i, lt);
    if (texto.trim() && !pila.length) throw new ErrorXml("Texto fuera del documento.");
    if (texto.includes("&")) decodificar(texto); // valida las entidades del texto
    if (xml.startsWith("<?", lt)) {
      const fin = xml.indexOf("?>", lt);
      if (fin < 0) throw new ErrorXml("Instrucción sin cerrar.");
      i = fin + 2;
      continue;
    }
    if (xml.startsWith("<!--", lt)) {
      const fin = xml.indexOf("-->", lt);
      if (fin < 0) throw new ErrorXml("Comentario sin cerrar.");
      i = fin + 3;
      continue;
    }
    if (xml.startsWith("<![CDATA[", lt)) {
      const fin = xml.indexOf("]]>", lt);
      if (fin < 0 || !pila.length) throw new ErrorXml("CDATA no válido.");
      i = fin + 3;
      continue;
    }
    if (xml.startsWith("<!", lt)) throw new ErrorXml("Declaración no admitida.");
    etiqueta.lastIndex = lt;
    const m = etiqueta.exec(xml);
    if (!m) throw new ErrorXml("Etiqueta mal formada.");
    i = etiqueta.lastIndex;
    const nombre = m[1];
    if (xml[lt + 1] === "/") {
      const abierta = pila.pop();
      if (!abierta || abierta.nombre !== nombre || m[2].trim() || m[3]) throw new ErrorXml(`Cierre inesperado de ${nombre}.`);
      continue;
    }
    if (raiz && !pila.length) throw new ErrorXml("El documento tiene más de una raíz.");
    const espacios = new Map(pila.at(-1)?.espacios ?? []);
    const crudos: [string, string][] = [];
    for (const a of m[2].matchAll(atributo)) {
      const valor = decodificar(a[2] ?? a[3] ?? "");
      if (a[1] === "xmlns") espacios.set("", valor);
      else if (a[1].startsWith("xmlns:")) espacios.set(a[1].slice(6), valor);
      else crudos.push([a[1], valor]);
    }
    const [prefijo, local] = nombre.includes(":") ? nombre.split(":") : ["", nombre];
    if (prefijo && !espacios.has(prefijo)) throw new ErrorXml(`Prefijo ${prefijo} sin declarar.`);
    const attrs = new Map<string, string>();
    for (const [k, v] of crudos) {
      const clave = k.includes(":") ? k.split(":")[1] : k;
      if (!k.includes(":") || k.startsWith("xsi:")) {
        if (attrs.has(clave) && !k.includes(":")) throw new ErrorXml(`Atributo ${k} repetido.`);
        if (!k.includes(":")) attrs.set(clave, v);
      }
    }
    const nodo: Nodo = { local, ns: espacios.get(prefijo) ?? null, attrs, hijos: [] };
    if (pila.length) pila.at(-1)!.nodo.hijos.push(nodo);
    else raiz = nodo;
    if (!m[3]) pila.push({ nodo, nombre, espacios });
  }
  if (pila.length) throw new ErrorXml(`Falta cerrar ${pila.at(-1)!.nombre}.`);
  if (!raiz) throw new ErrorXml("El archivo está vacío.");
  return raiz;
}

export function hijos(n: Nodo, local: string, ns: string): Nodo[] {
  return n.hijos.filter((h) => h.local === local && h.ns === ns);
}
