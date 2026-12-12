import type { EstadoFactura, EstadoFacturaGlobal } from "@/generated/prisma/enums";

export const ESTADO_FACTURA: Record<EstadoFactura, { texto: string; tono: "verde" | "gris" | "ambar" }> = {
  TIMBRADA: { texto: "Timbrada", tono: "verde" },
  BORRADOR: { texto: "Por timbrar", tono: "ambar" },
  VENTA_PUBLICO: { texto: "Venta al público", tono: "gris" },
  CANCELADA: { texto: "Cancelada", tono: "gris" },
};

export function folioDe(f: { serie: string | null; folio: number | null; estado: EstadoFactura }): string {
  if (f.serie && f.folio) return `Factura ${f.serie}-${f.folio}`;
  return f.estado === "VENTA_PUBLICO" ? "Para la factura global" : "Sin folio aún";
}

export const ESTADO_GLOBAL: Record<EstadoFacturaGlobal, { texto: string; tono: "verde" | "gris" | "ambar" }> = {
  ABIERTA: { texto: "Por timbrar", tono: "ambar" },
  TIMBRADA: { texto: "Timbrada", tono: "verde" },
  CANCELADA: { texto: "Cancelada", tono: "gris" },
};
