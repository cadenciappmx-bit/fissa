// Cómo queda el IVA de un concepto en un consultorio (reglas «registro-consultorio» y «estimulo-fronterizo»).
// Con aviso del estímulo en región fronteriza, lo que va al 16% se factura al 8%.
// Lo exento y lo de tasa 0% no cambian. El IVA nunca lo elige el usuario a mano sin aviso.
import type { IvaMaestro } from "./catalogo-parser";

export type TratamientoIva = "TASA_16" | "TASA_8" | "TASA_0" | "EXENTO";
export type ZonaConsultorio = { zona: "GENERAL" | "FRONTERIZA_NORTE" | "FRONTERIZA_SUR"; avisoFronterizo: boolean };

export function aplicaEstimulo(c: ZonaConsultorio): boolean {
  return c.zona !== "GENERAL" && c.avisoFronterizo;
}

/**
 * null cuando el concepto no se puede facturar solo (va dentro del servicio) o falta elegir (16% o exento).
 * `claveConEstimulo` es la marca del SAT en c_ClaveProdServ: con «no», la clave va al 16% aunque haya aviso.
 */
export function ivaEnConsultorio(iva: IvaMaestro, consultorio: ZonaConsultorio, claveConEstimulo = true): TratamientoIva | null {
  switch (iva) {
    case "TASA_16":
      return aplicaEstimulo(consultorio) && claveConEstimulo ? "TASA_8" : "TASA_16";
    case "TASA_0":
      return "TASA_0";
    case "EXENTO":
      return "EXENTO";
    default:
      return null;
  }
}

export const TASA: Record<TratamientoIva, number> = { TASA_16: 0.16, TASA_8: 0.08, TASA_0: 0, EXENTO: 0 };

export const ETIQUETA_TRATAMIENTO: Record<TratamientoIva, string> = {
  TASA_16: "16%",
  TASA_8: "8%",
  TASA_0: "0%",
  EXENTO: "Exento",
};
