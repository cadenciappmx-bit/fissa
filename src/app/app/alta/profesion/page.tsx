import type { Metadata } from "next";
import { Aviso } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { decidirConcepto, INCLUIR_ARTICULO, indiceVigenteONulo, resolucionesDe } from "@/lib/catalogo/servidor";
import { db } from "@/lib/db";
import { PROFESIONES } from "@/lib/profesiones";
import { FormularioPerfil, FormularioServicios } from "./formulario";

export const metadata: Metadata = { title: "Profesión y servicios" };

export default async function PasoProfesion() {
  const { profesional: sesion } = await requerirProfesional("configuracion");
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: sesion.id } });
  const indice = await indiceVigenteONulo();
  if (!indice) return <Aviso tipo="aviso">Todavía no hay una edición del catálogo publicada. Pide a administración que la publique.</Aviso>;
  const [conceptos, resoluciones] = await Promise.all([
    db.conceptoPersonal.findMany({ where: { profesionalId: profesional.id, articuloId: null }, orderBy: { orden: "asc" }, include: INCLUIR_ARTICULO }),
    resolucionesDe(profesional.id),
  ]);
  // Primero los servicios de su plantilla, en su orden
  const plantilla = indice.plantilla(profesional.profesion).map((t) => t.concepto_id);
  const servicios = conceptos
    .filter((c) => indice.concepto(c.conceptoId)?.tipo === "SERVICIO")
    .sort((a, b) => (plantilla.indexOf(a.conceptoId!) + 1 || 99) - (plantilla.indexOf(b.conceptoId!) + 1 || 99));
  const productosSugeridos = indice
    .plantilla(profesional.profesion)
    .filter((t) => t.concepto.tipo === "PRODUCTO")
    .map((t) => t.concepto.nombre);

  return (
    <div className="space-y-6">
      <FormularioPerfil profesiones={PROFESIONES} actual={profesional.profesion} titulo={profesional.titulo} cedula={profesional.cedula} />
      <FormularioServicios
        precioConIva={servicios[0]?.precioConIva ?? true}
        vendeProductos={profesional.vendeProductos}
        productosSugeridos={productosSugeridos}
        servicios={servicios.map((c) => {
          const d = decidirConcepto(indice, profesional, c, resoluciones);
          return {
            id: c.id,
            nombre: c.nombre,
            precio: c.precio === null ? null : Number(c.precio),
            activo: c.activo,
            favorito: c.favorito,
            pregunta: d.ok ? null : (d.pregunta ?? null),
            pendiente: d.ok ? null : d.motivo,
            exento: d.ok && d.iva === "EXENTO",
          };
        })}
      />
    </div>
  );
}
