import type { Metadata } from "next";
import { Fuentes } from "@/components/fuentes";
import { Etiqueta, Tarjeta } from "@/components/ui";
import { requerirUsuario } from "@/lib/auth";
import { db } from "@/lib/db";
import { ETIQUETA_CONFIANZA, ETIQUETA_IVA, ETIQUETA_TIPO } from "@/lib/fiscal/etiquetas";

export const metadata: Metadata = { title: "Catálogo maestro" };

export default async function AdminCatalogo() {
  await requerirUsuario("administracion");
  const conceptos = await db.conceptoMaestro.findMany({ where: { activo: true }, orderBy: { fila: "asc" } });
  const porProfesion = Map.groupBy(conceptos, (c) => c.profesion);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Catálogo maestro</h1>
        <p className="text-gris">
          {conceptos.length} conceptos importados de la hoja del catálogo fiscal. Para cambiarlos, edita la hoja y corre{" "}
          <code className="rounded bg-white px-1">npm run catalogo:importar</code>.
        </p>
      </div>
      {[...porProfesion].map(([profesion, lista]) => (
        <Tarjeta key={profesion} className="p-0">
          <h2 className="border-b border-linea px-5 py-3 text-lg font-semibold">{profesion}</h2>
          <ul className="divide-y divide-linea">
            {lista.map((c) => (
              <li key={c.id} className="space-y-1 px-5 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-gris">Fila {c.fila}</span>
                  <span className="font-medium">{c.concepto}</span>
                  <Etiqueta>{ETIQUETA_TIPO[c.tipo]}</Etiqueta>
                  <Etiqueta tono="verde">IVA {ETIQUETA_IVA[c.iva]}</Etiqueta>
                  <Etiqueta tono={c.confianza === "CONFIRMADO" ? "verde" : "ambar"}>
                    {ETIQUETA_CONFIANZA[c.confianza]}
                  </Etiqueta>
                </div>
                <p className="text-gris">
                  Clave SAT {c.claveSat ?? c.claveSatTexto} · Unidad {c.unidad ?? "—"}
                </p>
                <p>{c.nota}</p>
                <p className="text-xs text-gris">
                  {c.fundamento} <Fuentes fuentes={c.fuentes} />
                </p>
              </li>
            ))}
          </ul>
        </Tarjeta>
      ))}
    </div>
  );
}
