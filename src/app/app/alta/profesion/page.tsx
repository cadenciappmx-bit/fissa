import { notaParaProfesional } from "@/lib/fiscal/notas";
import type { Metadata } from "next";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { catalogoDeProfesion } from "@/lib/fiscal/catalogo";
import { PROFESIONES, profesionPorClave } from "@/lib/profesiones";
import { CambiarProfesion, FormularioCatalogo } from "./formulario";

export const metadata: Metadata = { title: "Profesión y precios" };

export default async function PasoProfesion() {
  const { profesional } = await requerirProfesional("configuracion");
  const [conceptos, maestros] = await Promise.all([
    db.concepto.findMany({
      where: { profesionalId: profesional.id },
      orderBy: { orden: "asc" },
      include: { maestro: { select: { iva: true, confianza: true, nota: true } } },
    }),
    catalogoDeProfesion(profesional.profesion),
  ]);
  const partesDelServicio = maestros.filter((m) => m.tipo === "PARTE_DEL_SERVICIO");
  const profesion = profesionPorClave(profesional.profesion);

  return (
    <div className="space-y-6">
      <CambiarProfesion profesiones={PROFESIONES} actual={profesional.profesion} />
      <FormularioCatalogo
        profesion={profesion?.nombre ?? profesional.profesion}
        precioConIva={conceptos[0]?.precioConIva ?? true}
        conceptos={conceptos.map((c) => ({
          id: c.id,
          nombre: c.nombre,
          tipo: c.tipo,
          iva: c.iva,
          ivaMaestro: c.maestro?.iva ?? c.iva,
          precio: Number(c.precio),
          activo: c.activo,
          frecuente: c.frecuente,
          porVerificar: c.maestro?.confianza === "POR_VERIFICAR",
          nota: notaParaProfesional(c.maestro?.nota),
        }))}
        partesDelServicio={partesDelServicio.map((p) => ({ concepto: p.concepto, nota: p.nota }))}
      />
    </div>
  );
}
