// Cómo queda el IVA de un concepto en un consultorio (regla R019 del catálogo).
// El 8% de la región fronteriza solo se aplica con evidencia: zona fronteriza, aviso presentado,
// folio del acuse y fecha dentro de la vigencia del decreto. Lo exento y lo de tasa 0% no cambian.
// El IVA nunca lo elige el usuario a mano.

export type IvaBase = "TASA_16" | "TASA_0" | "EXENTO";
export type TratamientoIva = "TASA_16" | "TASA_8" | "TASA_0" | "EXENTO";
export type ZonaConsultorio = {
  zona: "GENERAL" | "FRONTERIZA_NORTE" | "FRONTERIZA_SUR";
  avisoFronterizo: boolean;
  acuseEstimulo?: string | null;
};

/** Vigencia del decreto de estímulos fiscales de la región fronteriza que cubre el catálogo 2026. */
export const VIGENCIA_ESTIMULO = { desde: "2026-01-01", hasta: "2026-12-31" } as const;

export function enVigenciaEstimulo(fecha: Date): boolean {
  const dia = new Date(fecha.getTime() - 6 * 3600_000).toISOString().slice(0, 10); // hora del centro de México
  return dia >= VIGENCIA_ESTIMULO.desde && dia <= VIGENCIA_ESTIMULO.hasta;
}

/** Qué le falta al consultorio para el 8% (vacío si cumple). */
export function faltantesEstimulo(c: ZonaConsultorio, fecha: Date): string[] {
  if (c.zona === "GENERAL") return ["el consultorio no está en la región fronteriza"];
  const f: string[] = [];
  if (!c.avisoFronterizo) f.push("presentar el aviso del estímulo ante el SAT");
  if (!c.acuseEstimulo?.trim()) f.push("registrar el folio del acuse del aviso");
  if (!enVigenciaEstimulo(fecha)) f.push("que la fecha esté dentro de la vigencia del decreto");
  return f;
}

export function aplicaEstimulo(c: ZonaConsultorio, fecha: Date): boolean {
  return faltantesEstimulo(c, fecha).length === 0;
}

/** `claveConEstimulo` es la marca del SAT en c_ClaveProdServ: con «no», la clave va al 16% aunque haya aviso. */
export function ivaEnConsultorio(iva: IvaBase, consultorio: ZonaConsultorio, claveConEstimulo: boolean, fecha: Date): TratamientoIva {
  if (iva === "TASA_16") return aplicaEstimulo(consultorio, fecha) && claveConEstimulo ? "TASA_8" : "TASA_16";
  return iva;
}

export const TASA: Record<TratamientoIva, number> = { TASA_16: 0.16, TASA_8: 0.08, TASA_0: 0, EXENTO: 0 };

export const ETIQUETA_TRATAMIENTO: Record<TratamientoIva, string> = {
  TASA_16: "16%",
  TASA_8: "8%",
  TASA_0: "0%",
  EXENTO: "Exento",
};
