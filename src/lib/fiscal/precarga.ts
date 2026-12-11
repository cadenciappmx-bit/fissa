import type { PrismaClient } from "@/generated/prisma/client";
import { gruposDeCatalogo } from "../profesiones";

type Db = Pick<PrismaClient, "conceptoMaestro" | "concepto">;

/**
 * Conceptos del catálogo maestro que le aplican a una profesión: primero los de su propia
 * profesión y después los compartidos («Todas las profesiones»…), cada grupo en el orden de la hoja.
 */
export async function catalogoDeProfesion(db: Db, profesion: string) {
  const grupos = gruposDeCatalogo(profesion);
  const filas = await db.conceptoMaestro.findMany({
    where: { activo: true, profesion: { in: grupos } },
    orderBy: { fila: "asc" },
  });
  return filas.sort((a, b) => grupos.indexOf(a.profesion) - grupos.indexOf(b.profesion) || a.fila - b.fila);
}

/**
 * Copia el catálogo maestro de la profesión al catálogo propio del profesional.
 * Los renglones «Parte del servicio» no se copian: no se facturan solos, son guía.
 * Los precios empiezan en 0 y el profesional los ajusta en el alta.
 */
export async function precargarCatalogo(db: Db, profesionalId: string, profesion: string) {
  const maestros = (await catalogoDeProfesion(db, profesion)).filter((m) => m.tipo !== "PARTE_DEL_SERVICIO");
  let primerServicio = true;
  await db.concepto.createMany({
    data: maestros.map((m, i) => {
      const frecuente = m.tipo === "SERVICIO" && primerServicio;
      if (frecuente) primerServicio = false;
      return {
        profesionalId,
        maestroId: m.id,
        nombre: m.concepto,
        tipo: m.tipo,
        iva: m.iva,
        claveSat: m.claveSat,
        unidad: m.unidad,
        frecuente,
        orden: i,
      };
    }),
  });
  return maestros.length;
}
