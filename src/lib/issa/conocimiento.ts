// Búsqueda local en docs/conocimiento-fissa.md, sin modelo de IA y sin mandar la pregunta a nadie.
// Cada pregunta del documento (con sus «Otras formas») es una entrada; también cada pantalla («¿Para qué sirve…?»).
// Se puntúa por palabras raras compartidas (las comunes pesan poco) y pesa más el título que la respuesta.

export type Entrada = {
  seccion: string;
  tipo: "Tema" | "Pantalla";
  rutas: string[];
  titulo: string;
  otras: string[];
  respuesta: string;
  ir: string | null;
};

export function normalizar(t: string): string {
  return t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ñ% ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const VACIAS = new Set(
  (
    "a al algo algun alguna ante con como cual cuales de del el ella ellos en entre era es esa ese eso esta este esto " +
    "estan estas estos fue ha hay la las le les lo los me mi mis muy nada ni no nos o os para pero por porque que quien " +
    "se ser si sin sobre son su sus te ti tu tus un una uno unos unas ya yo hace hacer hago puedo puede debo tengo tiene " +
    "tienen quiero quieres sale salen dice cosa cosas favor hola oye tambien solo asi aqui alla donde cuando " +
    "estoy esta estar sea sirve servir"
  ).split(" "),
);

// Palabras distintas que en Fissa quieren decir lo mismo.
const SINONIMOS: Record<string, string> = {
  recepcionista: "recepcion",
  secretaria: "recepcion",
  asistente: "recepcion",
  cfdi: "factura",
  comprobante: "factura",
  recibo: "factura",
  facturo: "facturar",
  facture: "facturar",
  facturas: "factura",
  emitir: "facturar",
  emito: "facturar",
  timbro: "timbrar",
  consultas: "consulta",
  doctor: "medico",
  doctora: "medico",
  clinica: "consultorio",
  sucursal: "consultorio",
  impuesto: "impuestos",
  contadora: "contador",
  correo: "email",
  mail: "email",
  whats: "whatsapp",
  wasap: "whatsapp",
  pague: "pagar",
  pago: "pagar",
  pagos: "pagar",
  pagaron: "pagar",
  pagan: "pagar",
  cobre: "cobrar",
  cobro: "cobrar",
  cobran: "cobrar",
  deben: "cobrar",
  debe: "cobrar",
  equivoque: "corregir",
  error: "corregir",
  mal: "corregir",
  borrar: "cancelar",
  cancelo: "cancelar",
  anular: "cancelar",
  precio: "precios",
  costo: "cuesta",
  pongo: "poner",
  pido: "pedir",
  elijo: "elegir",
  escojo: "elegir",
  escoger: "elegir",
  pide: "pedir",
  pedirle: "pedir",
  ve: "ver",
  veo: "ver",
  consultorios: "consultorio",
  clinicas: "consultorio",
};

// Se quedan completas para no confundirse con otras de la misma raíz (consulta / consultorio).
const COMPLETAS = new Set(["consultorio"]);

/** Raíz sencilla: quita plurales y terminaciones comunes y se queda con las primeras letras. */
export function raiz(palabra: string): string {
  let p = SINONIMOS[palabra] ?? palabra;
  if (COMPLETAS.has(p)) return p;
  if (p.length > 5) p = p.replace(/(aciones|iciones|acion|icion|mente|ando|iendo|ados|adas|ado|ada|ar|er|ir|es|s)$/, "");
  else if (p.length > 3) p = p.replace(/s$/, "");
  return p.slice(0, 6);
}

export function palabras(t: string): string[] {
  return normalizar(t)
    .split(" ")
    .filter((p) => p.length > 1 && !VACIAS.has(p))
    .map(raiz);
}

/** Quita marcas de Markdown para mostrar la respuesta como texto. */
export function textoPlano(md: string): string {
  return md
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^- /gm, "• ")
    .replace(/^ {2,}(?=\S)/gm, "  ")
    .replace(/([^\n])\n(?!• |\n| )/g, "$1 ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Lee el documento con la estructura que revisa tests/conocimiento.test.ts. */
export function leerConocimiento(md: string): Entrada[] {
  const texto = md.replace(/<!--[\s\S]*?-->/g, "");
  const entradas: Entrada[] = [];
  for (const bloque of texto.split(/^## /m).slice(1)) {
    const [encabezado, ...resto] = bloque.split("\n");
    const m = /^(Tema|Pantalla): (.+)$/.exec(encabezado.trim());
    if (!m) continue;
    const tipo = m[1] as Entrada["tipo"];
    const seccion = m[2].trim();
    const cuerpo = resto.join("\n");
    const linea = (campo: string) => new RegExp(`^${campo}: (.+)$`, "m").exec(cuerpo)?.[1].trim() ?? null;
    const rutas = (linea("Ruta") ?? "").split(",").map((r) => r.trim()).filter(Boolean);
    const para = linea("Para qué sirve");
    if (tipo === "Pantalla" && para) {
      const que = /### Qué hay en la pantalla\n([\s\S]*?)(?=\n### |\n---|$)/.exec(cuerpo)?.[1].trim() ?? "";
      entradas.push({
        seccion,
        tipo,
        rutas,
        titulo: `¿Para qué sirve ${seccion}?`,
        otras: [`qué es ${seccion}`, `qué hay en ${seccion}`, `cómo funciona ${seccion}`],
        respuesta: [para, que].filter(Boolean).join("\n\n"),
        ir: rutas[0]?.startsWith("/app") && !rutas[0].includes("[") ? rutas[0] : null,
      });
    }
    for (const p of cuerpo.split(/^#### /m).slice(1)) {
      const lineas = p.split("\n");
      const otras = /^Otras formas: (.+)$/.exec(lineas[1] ?? "")?.[1].split(";").map((x) => x.trim()).filter(Boolean) ?? [];
      const ir = /^Ir a: (\S+)$/m.exec(p)?.[1] ?? null;
      const respuesta = lineas
        .slice(otras.length ? 2 : 1)
        .filter((l) => !l.startsWith("Ir a:"))
        .join("\n")
        .split(/\n(?:---|### )/)[0]
        .trim();
      entradas.push({ seccion, tipo, rutas, titulo: lineas[0].trim(), otras, respuesta, ir });
    }
  }
  return entradas;
}

type Campos = { titulo: Set<string>; otras: Set<string>; seccion: Set<string>; respuesta: Set<string>; formas: Set<string>[] };
type Indice = { entradas: Entrada[]; campos: Campos[]; idf: Map<string, number> };

export function indexar(entradas: Entrada[]): Indice {
  const campos = entradas.map((e) => ({
    titulo: new Set(palabras(e.titulo)),
    otras: new Set(palabras(e.otras.join(" "))),
    seccion: new Set(palabras(e.seccion)),
    respuesta: new Set(palabras(e.respuesta)),
    formas: [e.titulo, ...e.otras].map((f) => new Set(palabras(f))).filter((f) => f.size),
  }));
  const frecuencia = new Map<string, number>();
  for (const c of campos) for (const p of new Set([...c.titulo, ...c.otras, ...c.seccion, ...c.respuesta])) frecuencia.set(p, (frecuencia.get(p) ?? 0) + 1);
  const n = entradas.length;
  const idf = new Map([...frecuencia].map(([p, f]) => [p, Math.log(1 + n / f)]));
  return { entradas, campos, idf };
}

export type Resultado = { entrada: Entrada; puntos: number; confianza: number };

/**
 * Las entradas más parecidas a la pregunta. «confianza» es qué parte del peso de la pregunta quedó cubierta por
 * el título, las otras formas o el nombre de la sección (0 a 1). La pantalla actual desempata.
 */
export function buscar(indice: Indice, pregunta: string, ruta = ""): Resultado[] {
  const consulta = [...new Set(palabras(pregunta))];
  if (!consulta.length) return [];
  const maxIdf = Math.log(1 + indice.entradas.length);
  // Una palabra que no aparece en el documento cuenta a medias: baja la confianza, pero no tumba una buena coincidencia.
  const peso = (p: string) => indice.idf.get(p) ?? maxIdf / 2;
  const total = consulta.reduce((s, p) => s + peso(p), 0);
  return indice.entradas
    .map((entrada, i) => {
      const c = indice.campos[i];
      let puntos = 0;
      let fuerte = 0;
      for (const p of consulta) {
        const w = peso(p);
        const [factor, cubre] = c.titulo.has(p) ? [3, 1] : c.otras.has(p) ? [2.6, 1] : c.seccion.has(p) ? [1.4, 0.6] : c.respuesta.has(p) ? [0.8, 0] : [0, 0];
        puntos += factor * w;
        fuerte += cubre * w;
      }
      // La forma de preguntar más parecida (título u «Otras formas») desempata: gana la frase más cercana.
      const q = new Set(consulta);
      const parecido = Math.max(0, ...c.formas.map((f) => [...f].filter((p) => q.has(p)).length / new Set([...f, ...q]).size));
      puntos *= 1 + parecido;
      if (puntos > 0 && ruta && entrada.rutas.some((r) => ruta === r || (r !== "/app" && ruta.startsWith(r + "/")))) puntos *= 1.12;
      return { entrada, puntos, confianza: fuerte / total };
    })
    .filter((r) => r.puntos > 0)
    .sort((a, b) => b.puntos - a.puntos);
}
