import type { Metadata } from "next";
import { Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { buscarClave, UNIDADES, UNIDADES_PRODUCTO } from "@/lib/sat/claves";
import { FormularioConcepto } from "./formulario";

export const metadata: Metadata = { title: "Catálogo" };

export default async function Catalogo() {
  const { profesional } = await requerirProfesional("catalogo");
  const conceptos = await db.concepto.findMany({
    where: { profesionalId: profesional.id, tipo: { not: "PARTE_DEL_SERVICIO" } },
    orderBy: [{ activo: "desc" }, { orden: "asc" }],
    include: { maestro: { select: { iva: true, confianza: true, nota: true, claveSatTexto: true } } },
  });
  const unidades = UNIDADES_PRODUCTO.map((u) => ({ clave: u, nombre: UNIDADES[u] }));
  const grupos = [
    { titulo: "Servicios", lista: conceptos.filter((c) => c.tipo === "SERVICIO") },
    { titulo: "Productos", lista: conceptos.filter((c) => c.tipo === "PRODUCTO") },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Catálogo</h1>
        <p className="text-gris">Tus precios y la clave del SAT de cada concepto. El IVA lo pone tu profesión y no se cambia a mano.</p>
      </div>
      {grupos.map(
        (g) =>
          g.lista.length > 0 && (
            <section key={g.titulo} className="space-y-3">
              <h2 className="text-lg font-semibold">{g.titulo}</h2>
              {g.lista.map((c) => {
                const clave = buscarClave(c.claveSat);
                return (
                  <Tarjeta key={c.id} id={c.id} className="scroll-mt-6">
                    <FormularioConcepto
                      concepto={{
                        id: c.id,
                        nombre: c.nombre,
                        tipo: c.tipo,
                        iva: c.iva,
                        ivaMaestro: c.maestro?.iva ?? c.iva,
                        precio: Number(c.precio),
                        precioConIva: c.precioConIva,
                        claveSat: c.claveSat ?? "",
                        descripcionClave: clave?.descripcion ?? null,
                        claveConEstimulo: clave?.estimuloFronterizo ?? true,
                        unidad: c.unidad ?? (c.tipo === "SERVICIO" ? "E48" : "H87"),
                        frecuente: c.frecuente,
                        activo: c.activo,
                        porVerificar: c.maestro?.confianza === "POR_VERIFICAR" ? c.maestro.nota : null,
                        ayudaClave: !c.claveSat && c.maestro ? `${c.maestro.claveSatTexto}. ${c.maestro.nota}` : null,
                      }}
                      unidades={unidades}
                    />
                  </Tarjeta>
                );
              })}
            </section>
          ),
      )}
      <p className="text-sm text-gris">¿Te falta un concepto? Agregar productos propios con ayuda llega en un bloque siguiente; mientras, escríbenos desde Ayuda.</p>
    </div>
  );
}
