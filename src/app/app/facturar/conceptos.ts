import "server-only";
import { db } from "@/lib/db";
import { claveConEstimulo, decidirConcepto, INCLUIR_ARTICULO, renglonDeDecision, resolucionesDe } from "@/lib/catalogo/servidor";
import type { Pregunta } from "@/lib/compras/identificar";
import type { ConceptoUI } from "./facturar";

type Indice = Parameters<typeof decidirConcepto>[0];
type Profesional = Parameters<typeof decidirConcepto>[1] & { id: string };

/**
 * Los conceptos activos del profesional, cada uno ya decidido por el catálogo vigente; si está bloqueado, con su
 * pregunta o su ruta. Los usan Facturar y la captura rápida de ventas al público.
 */
export async function conceptosParaFacturar(indice: Indice, profesional: Profesional): Promise<ConceptoUI[]> {
  const [conceptos, resoluciones] = await Promise.all([
    db.conceptoPersonal.findMany({
      where: { profesionalId: profesional.id, activo: true },
      orderBy: [{ favorito: "desc" }, { orden: "asc" }],
      include: { ...INCLUIR_ARTICULO, articulo: { select: { ...INCLUIR_ARTICULO.articulo.select, pregunta: true } } },
    }),
    resolucionesDe(profesional.id),
  ]);
  return conceptos.map((c) => {
    const d = decidirConcepto(indice, profesional, c, resoluciones);
    const precio = c.precio === null ? null : Number(c.precio);
    const r = renglonDeDecision(d, c, { cantidad: 1, precio: precio ?? NaN, precioConIva: c.precioConIva }, claveConEstimulo);
    const preguntaArticulo = c.articulo?.estado === "PREGUNTA" ? (c.articulo.pregunta as Pregunta | null) : null;
    return {
      ...r,
      id: c.id,
      nombre: c.nombre,
      frecuente: c.favorito,
      precio,
      resolver:
        !d.ok && d.pregunta
          ? { servicio: d.pregunta }
          : preguntaArticulo && preguntaArticulo.tipo !== "REVENTA"
            ? { articuloId: c.articulo!.id, pregunta: preguntaArticulo }
            : null,
    };
  });
}
