// Profesiones del catálogo (hoja Profesiones, profesion_id estable). La profesión solo orienta qué
// servicios se proponen primero: no decide el IVA ni implica un título (eso lo declara el profesional).
import datos from "../../data/catalogo-fiscal/profesiones.json";

export type Profesion = { clave: string; nombre: string; persona: string };

export const PROFESIONES: Profesion[] = datos.profesiones;

export function profesionPorClave(clave: string): Profesion | undefined {
  return PROFESIONES.find((p) => p.clave === clave);
}

/** Nombres de las profesiones en los enlaces anteriores (/registro?profesion=podologia), para no romperlos. */
const ENLACES_ANTERIORES: Record<string, string> = {
  podologia: "POD", nutricion: "NUT", psicologia: "PSI", psiquiatria: "PSQ", fisioterapia: "FIS",
  "terapia-ocupacional": "TOC", "terapia-lenguaje": "TLG", "medicina-general": "MGE", "medico-especialista": "MES",
  oftalmologia: "OFT", odontologia: "ODO", optometria: "OPT", enfermeria: "ENF", laboratorio: "LAB",
  imagenologia: "IMG", audiologia: "AUD",
};

/** Profesión de un enlace: su clave del catálogo o el nombre anterior. */
export function profesionDeEnlace(valor: string | undefined): string | undefined {
  if (!valor) return undefined;
  const clave = ENLACES_ANTERIORES[valor] ?? valor;
  return profesionPorClave(clave) ? clave : undefined;
}
