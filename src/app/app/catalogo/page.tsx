import type { Metadata } from "next";
import { Aviso, BotonLink, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { SERVICIO_PROPIO } from "@/lib/catalogo/cuenta";
import { decidirConcepto, INCLUIR_ARTICULO, indiceVigenteONulo, resolucionesDe } from "@/lib/catalogo/servidor";
import { db } from "@/lib/db";
import { ETIQUETA_IVA } from "@/lib/fiscal/etiquetas";
import { notaParaProfesional } from "@/lib/fiscal/notas";
import { AgregarServicio, ListaCatalogo, ServicioPropio, type ConceptoCatalogo } from "./formulario";

export const metadata: Metadata = { title: "Catálogo" };

export default async function Catalogo({ searchParams }: PageProps<"/app/catalogo">) {
  const { resolver } = await searchParams;
  const { profesional: sesion } = await requerirProfesional("catalogo");
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: sesion.id } });
  const indice = await indiceVigenteONulo();
  const [conceptos, resoluciones, solicitudes] = await Promise.all([
    db.conceptoPersonal.findMany({ where: { profesionalId: profesional.id }, orderBy: [{ activo: "desc" }, { favorito: "desc" }, { orden: "asc" }], include: INCLUIR_ARTICULO }),
    resolucionesDe(profesional.id),
    db.solicitudRevision.findMany({ where: { profesionalId: profesional.id, articuloId: null }, orderBy: { creado: "desc" }, take: 20 }),
  ]);
  if (!indice) return <Aviso tipo="aviso">Todavía no hay una edición del catálogo publicada.</Aviso>;

  const filas: ConceptoCatalogo[] = conceptos.map((c) => {
    const d = decidirConcepto(indice, profesional, c, resoluciones);
    const cat = indice.concepto(c.conceptoId);
    return {
      id: c.id,
      nombre: c.nombre,
      tipo: cat?.tipo ?? (c.articuloId ? "PRODUCTO" : "SERVICIO"),
      precio: c.precio === null ? null : Number(c.precio),
      precioConIva: c.precioConIva,
      favorito: c.favorito,
      activo: c.activo,
      listo: d.ok,
      motivo: d.ok ? null : d.motivo,
      faltantes: d.ok ? [] : d.faltantes.map((f) => ({ texto: f.texto, href: f.href })),
      pregunta: d.ok ? null : (d.pregunta ?? null),
      porque: d.porque,
      nota: notaParaProfesional(cat?.nota),
      iva: d.ok ? ETIQUETA_IVA[d.iva] : null,
      articuloHref: c.articuloId ? `/app/productos/${c.articuloId}` : null,
      puedeCambiar: !d.ok && !d.pregunta && !c.articuloId && Object.keys((c.confirmacion as object | null) ?? {}).some((k) => k !== "edicion" && k !== "fecha"),
    };
  });
  const tiene = new Set(conceptos.map((c) => c.conceptoId));
  const sugeridos = new Set(indice.plantilla(profesional.profesion).map((t) => t.concepto_id));
  // «Otro servicio de salud» entra con su propio nombre desde «¿Cobras un servicio que no está en la lista?»
  const otros = indice.datos.Maestro.filter((m) => m.tipo === "SERVICIO" && !tiene.has(m.concepto_id) && m.concepto_id !== SERVICIO_PROPIO)
    .map((m) => ({ id: m.concepto_id, nombre: m.nombre, sugerido: sugeridos.has(m.concepto_id) }))
    .sort((a, b) => Number(b.sugerido) - Number(a.sugerido) || a.nombre.localeCompare(b.nombre));
  const pendientes = filas.filter((f) => f.activo && !f.listo).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="titulo-pagina">Catálogo</h1>
          <p className="text-gris">Tus servicios y productos con su precio. La clave y el IVA los pone Fissa con el catálogo vigente ({indice.edicion}).</p>
        </div>
        <BotonLink href="/app/productos" variante="secundario">
          Mis productos
        </BotonLink>
      </div>
      {pendientes > 0 && (
        <Aviso tipo="aviso">
          {pendientes === 1 ? "Un concepto necesita" : `${pendientes} conceptos necesitan`} una respuesta antes de facturarse. Son preguntas de una sola vez.
        </Aviso>
      )}

      <ListaCatalogo filas={filas} resolver={typeof resolver === "string" ? resolver : null} />

      <Tarjeta className="space-y-5">
        <AgregarServicio opciones={otros} />
        <ServicioPropio />
      </Tarjeta>

      {solicitudes.length > 0 && (
        <Tarjeta>
          <h2 className="titulo-seccion">Tus solicitudes a Fissa</h2>
          <ul className="mt-2 divide-y divide-linea text-sm">
            {solicitudes.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {s.descripcion}
                  <span className="block text-gris">{s.estado === "ABIERTA" ? s.motivo : s.respuesta}</span>
                </span>
                <Etiqueta tono={s.estado === "ABIERTA" ? "ambar" : "verde"}>{s.estado === "ABIERTA" ? "En revisión" : "Resuelta"}</Etiqueta>
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}
    </div>
  );
}
