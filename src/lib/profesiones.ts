import datos from "../../data/catalogo-fiscal/profesiones.json";

export type Profesion = {
  clave: string;
  nombre: string;
  persona: string;
  tituloMedico: boolean;
  grupos: string[];
};

export const PROFESIONES: Profesion[] = datos.profesiones;

export function profesionPorClave(clave: string): Profesion | undefined {
  return PROFESIONES.find((p) => p.clave === clave);
}

/** Valores de la columna «Profesión» del catálogo maestro que le aplican a esta profesión. */
export function gruposDeCatalogo(clave: string): string[] {
  return profesionPorClave(clave)?.grupos ?? [];
}
