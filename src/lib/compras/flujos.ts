// Preguntas por familia y rutas de servicios (data/catalogo-fiscal/Flujos_Fissa.json), ligadas por concepto_id.
// Son ejemplos de preguntas, no la clasificación: la respuesta solo elige entre claves candidatas del catálogo.
import flujosJson from "../../../data/catalogo-fiscal/Flujos_Fissa.json";

export type Respuesta = { nombre: string; clave_candidata: string | null };
export type Familia = {
  concepto_id: string;
  nombre: string;
  terminos: string[];
  pregunta: string;
  respuestas: Respuesta[];
  datos_requeridos: string;
};
export type RutaServicio = {
  conceptos: string[];
  pregunta: string;
  respuestas?: Record<string, string>;
  estudios?: Record<string, string>;
  acciones?: string[];
};
export type Flujos = { edicion_base: string; modo: string; familias: Familia[]; servicios: RutaServicio[] };

export const FLUJOS = flujosJson as unknown as Flujos;

export function plano(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Términos que la descripción contiene como palabra completa (admite plural en -s y -es). */
function terminosEn(texto: string, f: Familia): string[] {
  const t = ` ${plano(texto)} `;
  return f.terminos.filter((x) => {
    const p = plano(x);
    return t.includes(` ${p} `) || t.includes(` ${p}s `) || t.includes(` ${p}es `);
  });
}

/**
 * Familias que menciona un texto, de la coincidencia más específica a la más general: gana el término
 * más largo («lentes de contacto» antes que «lente»; «hidratante para pies» antes que «crema»).
 */
export function familiasDeTexto(texto: string, flujos: Flujos = FLUJOS): { familia: Familia; termino: string }[] {
  const hallazgos = flujos.familias
    .map((familia) => ({ familia, termino: terminosEn(texto, familia).sort((a, b) => b.length - a.length)[0] }))
    .filter((h): h is { familia: Familia; termino: string } => Boolean(h.termino));
  hallazgos.sort((a, b) => plano(b.termino).length - plano(a.termino).length);
  // Si un término más largo contiene al otro (lente ⊂ lente de contacto), el corto no cuenta
  const contiene = (largo: string, corto: string) => ["", "s", "es"].some((f) => ` ${plano(largo)} `.includes(` ${plano(corto)}${f} `));
  return hallazgos.filter((h, i) => !hallazgos.slice(0, i).some((g) => contiene(g.termino, h.termino)));
}

export function familia(conceptoId: string, flujos: Flujos = FLUJOS): Familia | undefined {
  return flujos.familias.find((f) => f.concepto_id === conceptoId);
}

export function rutaServicio(conceptoId: string, flujos: Flujos = FLUJOS): RutaServicio | undefined {
  return flujos.servicios.find((s) => s.conceptos.includes(conceptoId));
}

/** Palabras de relleno en los nombres de las respuestas: no distinguen una de otra. */
const RELLENO = new Set(["solo", "otro", "otra", "otros", "otras", "para", "listos", "listo", "comer", "como", "desde", "sobre", "clorhidrato", "nitrato"]);

/** ¿La palabra de la respuesta aparece en el texto? Acepta plural y la misma raíz («vitamina» ~ «vitamínico»). */
function aparece(palabra: string, tokens: string[]): boolean {
  return tokens.some(
    (t) =>
      t === palabra ||
      t === `${palabra}s` ||
      t === `${palabra}es` ||
      palabra === `${t}s` ||
      palabra === `${t}es` ||
      (palabra.length >= 6 && t.length >= 6 && palabra.slice(0, 6) === t.slice(0, 6)),
  );
}

/**
 * La respuesta de la familia que nombra lo que dice el texto (p. ej. «clotrimazol», «guantes», «avena»).
 * Gana la que comparte más palabras con el texto; si dos empatan, no se sugiere ninguna (que elija el profesional).
 */
export function respuestaDeTexto(texto: string, f: Familia): Respuesta | undefined {
  const tokens = plano(texto).split(" ").filter(Boolean);
  const puntos = f.respuestas
    .filter((r) => r.clave_candidata)
    .map((r) => {
      const palabras = plano(r.nombre).split(" ").filter((p) => p.length >= 4 && !RELLENO.has(p));
      const hits = palabras.filter((p) => aparece(p, tokens)).length;
      return { r, hits, todas: palabras.length > 0 && hits === palabras.length };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => Number(b.todas) - Number(a.todas) || b.hits - a.hits);
  if (!puntos.length) return undefined;
  const [primera, segunda] = puntos;
  if (segunda && segunda.todas === primera.todas && segunda.hits === primera.hits) return undefined;
  return primera.r;
}
