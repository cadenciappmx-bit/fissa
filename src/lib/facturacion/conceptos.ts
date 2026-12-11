import "server-only";
import type { RenglonEntrada } from "@/lib/fiscal/motor";
import { varianteDe } from "@/lib/sat/sugerencias";
import { renglonDeConcepto, type ConceptoParaRenglon } from "./emitir";

/** Lo que la pantalla de Facturar necesita de cada concepto del catálogo. */
export type ConceptoUI = RenglonEntrada & {
  id: string;
  nombre: string;
  frecuente: boolean;
  /** Si dice «Según …»: qué preguntar en palabras (las claves no se muestran). */
  elegir: { pregunta: string; ejemplo: string; opciones: { nombre: string; detalle: string; clave: string }[] } | null;
};

export type ConceptoConMaestro = ConceptoParaRenglon & {
  precio: unknown;
  frecuente: boolean;
  maestro: { confianza: string; nota: string; concepto: string } | null;
};

export const INCLUIR_MAESTRO = { maestro: { select: { confianza: true, nota: true, concepto: true } } } as const;

export function conceptoParaPantalla(c: ConceptoConMaestro): ConceptoUI {
  const precio = Number(c.precio);
  const variante = c.claveSat ? null : varianteDe(c.maestro?.concepto);
  return {
    ...renglonDeConcepto(c, { cantidad: 1, precio }),
    id: c.id,
    nombre: c.nombre,
    frecuente: c.frecuente,
    precio,
    elegir: variante
      ? { pregunta: variante.pregunta, ejemplo: variante.ejemplo, opciones: variante.opciones.map(({ nombre, detalle, clave }) => ({ nombre, detalle, clave })) }
      : c.claveSat
        ? null
        : { pregunta: "¿Qué es exactamente?", ejemplo: "escribe su nombre", opciones: [] },
  };
}
