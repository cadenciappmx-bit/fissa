// Textos para mostrar al profesional: claros y sin siglas del SAT cuando se puede.
import type { IvaBase } from "./iva";

export const ETIQUETA_IVA: Record<IvaBase, string> = {
  TASA_16: "16%",
  TASA_0: "0%",
  EXENTO: "Exento",
};

export const EXPLICACION_IVA: Record<IvaBase, string> = {
  TASA_16: "Se cobra 16% de IVA al paciente (8% en un consultorio fronterizo con el estímulo).",
  TASA_0: "Lleva IVA, pero a tasa 0%: el paciente no paga IVA.",
  EXENTO: "No lleva IVA. En la factura se marca como exento.",
};

export const ETIQUETA_TIPO = { SERVICIO: "Servicio", PRODUCTO: "Producto" } as const;

export const REGIMENES = {
  "612": "Actividades empresariales y profesionales",
  "626": "Régimen Simplificado de Confianza (RESICO)",
} as const;
