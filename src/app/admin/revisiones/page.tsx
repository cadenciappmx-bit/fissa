import type { Metadata } from "next";
import { Aviso, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirUsuario } from "@/lib/auth";
import type { Confirmacion } from "@/lib/catalogo/decision";
import { supuestoDeSolicitud } from "@/lib/catalogo/revision";
import { indiceVigenteONulo } from "@/lib/catalogo/servidor";
import { UNIDADES_VENTA } from "@/lib/compras/identificar";
import { db } from "@/lib/db";
import { buscarClave } from "@/lib/sat/claves";

const descripcionClave = (c: string) => buscarClave(c)?.descripcion ?? null;
import { ResolverArticulo, ResolverServicio } from "../formularios";

export const metadata: Metadata = { title: "Revisiones" };

const TIPO: Record<string, string> = {
  CONCEPTO_NUEVO: "Concepto nuevo",
  ARTICULO: "Artículo",
  RECLASIFICAR: "Reclasificar",
  EXENCION: "Exención solicitada",
  ALCANCE: "Alcance del servicio",
};

type Evidencia = {
  tipo?: string;
  fecha?: string;
  detalle?: string;
  fuente?: string;
};

export default async function Revisiones() {
  await requerirUsuario("administracion");
  const indice = await indiceVigenteONulo();
  if (!indice)
    return (
      <Aviso tipo="aviso">
        Publica una edición del catálogo para resolver expedientes.
      </Aviso>
    );
  const [abiertas, cerradas, resoluciones] = await Promise.all([
    db.solicitudRevision.findMany({
      where: { estado: "ABIERTA" },
      orderBy: { creado: "asc" },
      include: {
        profesional: { select: { nombre: true } },
        articulo: {
          include: {
            proveedores: { take: 3, orderBy: { ultimaCompra: "desc" } },
          },
        },
      },
    }),
    db.solicitudRevision.findMany({
      where: { estado: { not: "ABIERTA" } },
      orderBy: { resueltaEn: "desc" },
      take: 20,
      include: { profesional: { select: { nombre: true } } },
    }),
    db.resolucionFiscal.findMany({ orderBy: { creado: "desc" }, take: 30 }),
  ]);
  const productos = indice.datos.Maestro.filter(
    (m) => m.tipo === "PRODUCTO",
  ).map((m) => ({ id: m.concepto_id, nombre: m.nombre }));
  const unidades = Object.entries(UNIDADES_VENTA).map(([clave, nombre]) => ({
    clave,
    nombre,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Revisiones</h1>
        <p className="text-gris">
          Lo que Fissa no decide sola. Cada expediente trae motivo, evidencia y
          fuentes; al cerrarlo se avisa al profesional y la decisión se
          reutiliza.
        </p>
      </div>
      {abiertas.length === 0 && <Aviso>No hay expedientes abiertos.</Aviso>}
      {abiertas.map((s) => {
        const perfil = indice.perfilDe(s.conceptoId);
        const conResolucion =
          !s.articuloId &&
          !!supuestoDeSolicitud(
            perfil?.control,
            s.datos as Confirmacion | null,
          );
        const evidencia = [
          ...((s.evidencia as Evidencia[]) ?? []),
          ...((s.articulo?.evidencia as Evidencia[]) ?? []),
        ].filter(
          (e, i, l) =>
            l.findIndex((x) => x.tipo === e.tipo && x.detalle === e.detalle) ===
            i,
        );
        return (
          <Tarjeta key={s.id} className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Etiqueta tono="ambar">{TIPO[s.tipo]}</Etiqueta>
              <span className="font-semibold">{s.descripcion}</span>
              <span className="text-sm text-gris">
                · {s.profesional.nombre} ·{" "}
                {s.creado.toLocaleDateString("es-MX")}
              </span>
            </div>
            <p className="text-sm">{s.motivo}</p>
            {s.conceptoId && (
              <p className="text-xs text-gris">
                {s.conceptoId} · {indice.concepto(s.conceptoId)?.nombre} ·
                perfil {perfil?.perfil_id} ({perfil?.control})
              </p>
            )}
            {s.articulo && (
              <div className="rounded-xl bg-hueso p-3 text-xs">
                <p className="font-medium">
                  {s.articulo.nombre}
                  {s.articulo.gtin ? ` · GTIN ${s.articulo.gtin}` : ""}
                  {s.articulo.claveSat
                    ? ` · clave propuesta ${s.articulo.claveSat} (${descripcionClave(s.articulo.claveSat) ?? "no existe"})`
                    : ""}
                </p>
                {s.articulo.proveedores.map((p) => (
                  <p key={p.id} className="text-gris">
                    {p.nombreProveedor ?? p.rfcProveedor}: «{p.descripcion}» ·
                    clave {p.claveProveedor} (
                    {descripcionClave(p.claveProveedor ?? "") ?? "—"}) ·{" "}
                    {p.unidadCompra}
                  </p>
                ))}
              </div>
            )}
            {evidencia.length > 0 && (
              <ul className="space-y-0.5 text-xs text-gris">
                {evidencia.map((e, i) => (
                  <li key={i}>
                    {e.fecha
                      ? new Date(e.fecha).toLocaleDateString("es-MX")
                      : ""}{" "}
                    · {e.tipo} · {e.detalle}
                  </li>
                ))}
              </ul>
            )}
            {(s.fuentes as string[]).length > 0 && (
              <p className="text-xs text-gris">
                Fuentes: {(s.fuentes as string[]).join(", ")}
              </p>
            )}
            <p className="text-xs text-gris">
              Responsable: {s.responsable ?? "sin asignar"}
            </p>
            <div className="border-t border-linea pt-3">
              {s.articuloId ? (
                <ResolverArticulo
                  id={s.id}
                  productos={productos}
                  unidades={unidades}
                  conceptoId={s.articulo?.conceptoId ?? null}
                  clave={s.articulo?.claveSat ?? null}
                />
              ) : (
                <ResolverServicio id={s.id} conResolucion={conResolucion} />
              )}
            </div>
          </Tarjeta>
        );
      })}

      {resoluciones.length > 0 && (
        <Tarjeta>
          <h2 className="font-semibold">Resoluciones documentadas</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {resoluciones.map((r) => (
              <li key={r.id}>
                {r.conceptoId} · {r.supuesto} · {r.claveSat} · {r.factor}
                {r.tasa !== null ? ` ${Number(r.tasa)}` : ""} · {r.documento} ·
                v{r.version} ·{" "}
                {r.profesionalId ? "una cuenta" : "todas las cuentas"}
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}
      {cerradas.length > 0 && (
        <Tarjeta>
          <h2 className="font-semibold">Cerradas recientemente</h2>
          <ul className="mt-2 space-y-1 text-sm text-gris">
            {cerradas.map((s) => (
              <li key={s.id}>
                {s.descripcion} · {s.profesional.nombre} ·{" "}
                {s.estado === "RESUELTA" ? "resuelta" : "no procede"}:{" "}
                {s.respuesta}
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}
    </div>
  );
}
