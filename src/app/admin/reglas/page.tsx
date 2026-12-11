import type { Metadata } from "next";
import { Fuentes } from "@/components/fuentes";
import { Etiqueta, Tarjeta } from "@/components/ui";
import { requerirUsuario } from "@/lib/auth";
import { db } from "@/lib/db";
import { ETIQUETA_CONFIANZA } from "@/lib/fiscal/etiquetas";

export const metadata: Metadata = { title: "Reglas al facturar" };

export default async function AdminReglas() {
  await requerirUsuario("administracion");
  const reglas = await db.reglaFiscal.findMany({ where: { activa: true }, orderBy: { fila: "asc" } });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Reglas al facturar</h1>
        <p className="text-gris">
          {reglas.length} reglas. Cada una se vuelve una validación o un aviso al facturar; el código las busca por su
          clave.
        </p>
      </div>
      <Tarjeta className="p-0">
        <ul className="divide-y divide-linea">
          {reglas.map((r) => (
            <li key={r.id} className="space-y-1 px-5 py-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-gris">Fila {r.fila}</span>
                <span className="font-semibold">{r.situacion}</span>
                <code className="rounded bg-hueso px-1.5 text-xs">{r.clave}</code>
                <Etiqueta tono={r.confianza === "CONFIRMADO" ? "verde" : "ambar"}>{ETIQUETA_CONFIANZA[r.confianza]}</Etiqueta>
              </div>
              <p>{r.accion}</p>
              <p className="text-xs text-gris">
                {r.fundamento} <Fuentes fuentes={r.fuentes} />
              </p>
            </li>
          ))}
        </ul>
      </Tarjeta>
    </div>
  );
}
