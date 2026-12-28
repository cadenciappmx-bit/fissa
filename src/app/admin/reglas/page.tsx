import type { Metadata } from "next";
import { Aviso, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirUsuario } from "@/lib/auth";
import { cargarDatos, edicionVigente } from "@/lib/catalogo/base";
import { COBERTURA, ETIQUETA_COBERTURA } from "@/lib/fiscal/cobertura";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Reglas al facturar" };

export default async function ReglasAdmin() {
  await requerirUsuario("administracion");
  const vigente = await edicionVigente(db);
  if (!vigente) return <Aviso tipo="aviso">No hay edición vigente.</Aviso>;
  const datos = await cargarDatos(db, vigente.id);
  const fuentes = new Map(datos.Fuentes.map((f) => [f.fuente_id, f]));
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Reglas al facturar</h1>
        <p className="text-gris">Las {datos.Reglas.length} reglas de la edición {vigente.edicion} y dónde las aplica Fissa.</p>
      </div>
      <Tarjeta className="p-0">
        <ul className="divide-y divide-linea">
          {datos.Reglas.map((r) => {
            const c = COBERTURA[r.regla_id];
            const f = r.fuente_id ? fuentes.get(r.fuente_id) : null;
            return (
              <li key={r.regla_id} className="space-y-1 p-5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold">{r.regla_id}</span>
                  <span className="font-medium">{r.situacion}</span>
                  {c ? <Etiqueta tono={c.estado === "APLICADA" ? "verde" : c.estado === "AVISO" ? "ambar" : "gris"}>{ETIQUETA_COBERTURA[c.estado]}</Etiqueta> : <Etiqueta tono="ambar">Sin cobertura</Etiqueta>}
                </div>
                <p className="text-gris">{r.accion}</p>
                {c && (
                  <p>
                    {c.como} <span className="font-mono text-xs text-gris">{c.donde}</span>
                  </p>
                )}
                {r.fundamento && <p className="text-xs text-gris">{r.fundamento}</p>}
                {f && (
                  <p className="text-xs">
                    {f.url ? (
                      <a href={f.url} target="_blank" rel="noreferrer" className="text-verde underline">
                        {f.referencia}
                      </a>
                    ) : (
                      f.referencia
                    )}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </Tarjeta>
    </div>
  );
}
