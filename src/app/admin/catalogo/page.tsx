import type { Metadata } from "next";
import { Aviso, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirUsuario } from "@/lib/auth";
import { cargarDatos, edicionVigente } from "@/lib/catalogo/base";
import { diferencias, diferenciasATexto } from "@/lib/catalogo/contenido";
import { db } from "@/lib/db";
import { Publicar, Retirar, SubirEdicion } from "../formularios";

export const metadata: Metadata = { title: "Catálogo fiscal" };

const ESTADO = { IMPORTADA: { t: "Importada", tono: "ambar" }, PUBLICADA: { t: "Publicada", tono: "verde" }, RETIRADA: { t: "Retirada", tono: "gris" } } as const;

export default async function CatalogoAdmin({ searchParams }: PageProps<"/admin/catalogo">) {
  await requerirUsuario("administracion");
  const { ver } = await searchParams;
  const [ediciones, vigente, bitacora] = await Promise.all([
    db.edicionCatalogo.findMany({ orderBy: { importada: "desc" } }),
    edicionVigente(db),
    db.bitacoraCatalogo.findMany({ orderBy: { fecha: "desc" }, take: 30 }),
  ]);
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  const base = vigente ? await cargarDatos(db, vigente.id) : null;
  // Diferencias de cada edición sin publicar contra la vigente: se ven antes de publicar
  const cambios = new Map<string, string[]>();
  for (const e of ediciones.filter((x) => x.estado === "IMPORTADA")) {
    cambios.set(e.id, base ? diferenciasATexto(diferencias(base, await cargarDatos(db, e.id))) : ["Primera edición: no hay otra con qué comparar."]);
  }
  const mostrar = ediciones.find((e) => e.edicion === ver) ?? (vigente && ediciones.find((e) => e.id === vigente.id));
  const datos = mostrar ? (mostrar.id === vigente?.id ? base! : await cargarDatos(db, mostrar.id)) : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Catálogo fiscal</h1>
        <p className="text-gris">Ediciones del catálogo maestro. Se importan sin publicar, se revisan sus diferencias y solo administración las publica con su vigencia. Nunca se borran.</p>
      </div>
      {!vigente && <Aviso tipo="aviso">No hay edición vigente: nadie puede facturar hasta publicar una.</Aviso>}

      <Tarjeta className="space-y-3">
        <h2 className="font-semibold">Subir una edición</h2>
        <SubirEdicion />
        <p className="text-xs text-gris">
          Desde la terminal: <code>npm run catalogo:validar</code> (no escribe), <code>npm run catalogo -- excel archivo.xlsx --salida nuevo.json</code> y <code>npm run catalogo:importar</code>.
        </p>
      </Tarjeta>

      <Tarjeta className="p-0">
        <ul className="divide-y divide-linea">
          {ediciones.map((e) => (
            <li key={e.id} className="space-y-3 p-5">
              <div className="flex flex-wrap items-center gap-3">
                <a href={`?ver=${e.edicion}`} className="font-mono font-semibold hover:underline">
                  {e.edicion}
                </a>
                <Etiqueta tono={ESTADO[e.estado].tono}>{ESTADO[e.estado].t}</Etiqueta>
                {vigente?.id === e.id && <Etiqueta tono="verde">Vigente</Etiqueta>}
                <span className="text-sm text-gris">
                  Revisión de origen {e.revisionOrigen} · importada {e.importada.toLocaleDateString("es-MX")}
                  {e.vigenteDesde && ` · rige desde ${e.vigenteDesde.toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" })}`}
                  {e.aprobadaPor && ` · aprobó ${e.aprobadaPor}`}
                </span>
              </div>
              <p className="text-xs text-gris">
                {Object.entries(e.conteos as Record<string, number>)
                  .map(([k, v]) => `${k} ${v}`)
                  .join(" · ")}
              </p>
              {e.estado === "IMPORTADA" && (
                <>
                  <details className="text-sm">
                    <summary className="cursor-pointer text-verde">Diferencias contra la vigente ({cambios.get(e.id)?.length ?? 0})</summary>
                    <ul className="mt-2 max-h-72 overflow-auto rounded-xl bg-hueso p-3 font-mono text-xs">
                      {(cambios.get(e.id) ?? []).map((l, i) => (
                        <li key={i}>{l}</li>
                      ))}
                    </ul>
                  </details>
                  <Publicar edicion={e.edicion} hoy={hoy} />
                </>
              )}
              {e.estado === "PUBLICADA" && <Retirar edicion={e.edicion} />}
            </li>
          ))}
        </ul>
      </Tarjeta>

      {mostrar && datos && (
        <Tarjeta className="overflow-x-auto p-0">
          <h2 className="p-5 pb-3 font-semibold">Conceptos de {mostrar.edicion}</h2>
          <table className="w-full text-left text-sm">
            <thead className="border-y border-linea text-gris">
              <tr>
                <th className="px-4 py-2 font-medium">ID</th>
                <th className="px-4 py-2 font-medium">Concepto</th>
                <th className="px-4 py-2 font-medium">Perfil</th>
                <th className="px-4 py-2 font-medium">Control</th>
                <th className="px-4 py-2 font-medium">Estado</th>
                <th className="px-4 py-2 font-medium">Revisión</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linea">
              {datos.Maestro.map((c) => {
                const p = datos.Perfiles.find((x) => x.perfil_id === c.perfil_id);
                return (
                  <tr key={c.concepto_id}>
                    <td className="px-4 py-2 font-mono text-xs">{c.concepto_id}</td>
                    <td className="px-4 py-2">
                      {c.nombre}
                      <span className="block text-xs text-gris">{c.tipo === "SERVICIO" ? "Servicio" : "Producto"}</span>
                    </td>
                    <td className="px-4 py-2 text-xs">
                      {c.perfil_id} · {p?.clave_sat ?? "por artículo"} · {p?.factor_base}
                      {p?.tasa_base !== null && p?.tasa_base !== undefined ? ` ${p.tasa_base}` : ""}
                    </td>
                    <td className="px-4 py-2 text-xs">{p?.control}</td>
                    <td className="px-4 py-2 text-xs">{c.estado}</td>
                    <td className="px-4 py-2 text-xs">{c.revision === "NINGUNA" ? "—" : <Etiqueta tono="ambar">{c.revision}</Etiqueta>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Tarjeta>
      )}

      <Tarjeta>
        <h2 className="font-semibold">Bitácora</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {bitacora.map((b) => (
            <li key={b.id} className="text-gris">
              {b.fecha.toLocaleString("es-MX", { timeZone: "America/Mexico_City" })} · <span className="text-tinta">{b.accion}</span> {b.edicion ?? ""} · {b.usuario}
            </li>
          ))}
        </ul>
      </Tarjeta>
    </div>
  );
}
