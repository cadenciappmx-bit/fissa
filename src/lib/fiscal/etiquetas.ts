// Textos para mostrar al profesional: claros y sin siglas del SAT cuando se puede.
import type { Confianza, IvaMaestro, TipoConcepto } from "./catalogo-parser";

export const ETIQUETA_IVA: Record<IvaMaestro, string> = {
  TASA_16: "16%",
  TASA_0: "0%",
  EXENTO: "Exento",
  SEGUN_SERVICIO: "Va dentro del servicio",
  VARIABLE: "16% o exento",
};

export const EXPLICACION_IVA: Record<IvaMaestro, string> = {
  TASA_16: "Se cobra 16% de IVA al paciente.",
  TASA_0: "Lleva IVA, pero a tasa 0%: el paciente no paga IVA.",
  EXENTO: "No lleva IVA. En la factura se marca como exento.",
  SEGUN_SERVICIO: "No se factura solo: se incluye en el precio del servicio.",
  VARIABLE: "Depende de quién lo presta y qué incluye; elige al facturar.",
};

export const ETIQUETA_TIPO: Record<TipoConcepto, string> = {
  SERVICIO: "Servicio",
  PRODUCTO: "Producto",
  PARTE_DEL_SERVICIO: "Parte del servicio",
};

export const ETIQUETA_CONFIANZA: Record<Confianza, string> = {
  CONFIRMADO: "Confirmado",
  PROBABLE: "Probable",
  POR_VERIFICAR: "Por verificar",
};

export const REGIMENES = {
  "612": "Actividades empresariales y profesionales",
  "626": "Régimen Simplificado de Confianza (RESICO)",
} as const;
