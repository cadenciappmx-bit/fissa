import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Aviso, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { indiceVigenteONulo } from "@/lib/catalogo/servidor";
import { evidencias, explicarArticulo } from "@/lib/compras/explicar";
import type { Pregunta } from "@/lib/compras/identificar";
import { db } from "@/lib/db";
import {
  ConfirmarEmpaque,
  PrecioArticulo,
  PreguntaArticulo,
  VincularCodigo,
} from "../componentes";

export const metadata: Metadata = { title: "Producto" };

const ESTADO: Record<
  string,
  { texto: string; tono: "verde" | "gris" | "ambar" }
> = {
  IDENTIFICADO: { texto: "Listo para facturar", tono: "verde" },
  PREGUNTA: { texto: "Falta un dato", tono: "ambar" },
  BORRADOR: { texto: "Solo borradores", tono: "ambar" },
  REVISION: { texto: "Lo revisa Fissa", tono: "gris" },
  USO_INTERNO: { texto: "Uso en consulta", tono: "gris" },
  DESCARTADO: { texto: "No lo vendes", tono: "gris" },
};

export default async function Producto({
  params,
}: PageProps<"/app/productos/[id]">) {
  const { id } = await params;
  const { profesional } = await requerirProfesional("catalogo");
  const a = await db.articulo.findFirst({
    where: { id, profesionalId: profesional.id },
    include: {
      proveedores: { orderBy: { ultimaCompra: "desc" } },
      conceptos: { select: { precio: true } },
      solicitudes: { orderBy: { creado: "desc" }, take: 1 },
    },
  });
  if (!a) notFound();
  const indice = await indiceVigenteONulo();
  const pregunta = a.pregunta as Pregunta | null;
  const familia = a.conceptoId
    ? (indice?.concepto(a.conceptoId)?.nombre ?? null)
    : null;
  const expediente = a.solicitudes[0];
  const e = ESTADO[a.estado];

  return (
    <div className="space-y-4">
      <Link href="/app/productos" className="text-sm text-verde">
        ← Mis productos
      </Link>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="font-marca text-2xl font-semibold">{a.nombre}</h1>
        <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
      </header>
      {a.motivo && a.estado !== "IDENTIFICADO" && (
        <p className="text-gris">{a.motivo}</p>
      )}

      {a.estado === "PREGUNTA" && pregunta && pregunta.tipo !== "REVENTA" && (
        <Tarjeta>
          <PreguntaArticulo articuloId={a.id} pregunta={pregunta} conPrecio />
        </Tarjeta>
      )}
      {a.estado === "PREGUNTA" && pregunta?.tipo === "REVENTA" && (
        <Aviso>
          Falta confirmar si lo vendes tal como lo compras: hazlo junto con su
          lote en{" "}
          <Link href="/app/productos" className="underline">
            Mis productos
          </Link>
          .
        </Aviso>
      )}
      {a.estado === "BORRADOR" && (
        <Tarjeta className="space-y-2">
          <p className="text-sm">
            La compra no se pudo verificar con el SAT. Confírmalo con el empaque
            para poder timbrar.
          </p>
          <ConfirmarEmpaque articuloId={a.id} />
        </Tarjeta>
      )}
      {a.estado === "REVISION" && expediente && (
        <Aviso titulo="Expediente en revisión">
          {expediente.motivo} Responsable: {expediente.responsable ?? "Fissa"}.
          Te avisamos al resolverlo; mientras, puedes preparar borradores.
        </Aviso>
      )}
      {expediente?.estado === "RESUELTA" && (
        <Aviso titulo="Fissa lo resolvió">{expediente.respuesta}</Aviso>
      )}

      {(a.estado === "IDENTIFICADO" || a.estado === "BORRADOR") && (
        <Tarjeta className="space-y-4">
          <PrecioArticulo
            articuloId={a.id}
            precio={
              a.conceptos[0]?.precio ? Number(a.conceptos[0].precio) : null
            }
            presentacion={a.presentacion}
          />
          <VincularCodigo articuloId={a.id} gtin={a.gtin} />
        </Tarjeta>
      )}

      <details className="rounded-2xl border border-linea bg-white p-5 text-sm">
        <summary className="cursor-pointer font-semibold">
          Por qué se clasificó así
        </summary>
        <ul className="mt-3 list-disc space-y-1 pl-5">
          {explicarArticulo(a, familia).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        {a.proveedores.length > 0 && (
          <>
            <p className="mt-4 font-semibold">Cómo te lo vende tu proveedor</p>
            <ul className="mt-1 space-y-1 text-gris">
              {a.proveedores.map((p) => (
                <li key={p.id}>
                  {p.nombreProveedor ?? p.rfcProveedor} · «{p.descripcion}» ·
                  clave {p.claveProveedor} · unidad {p.unidadCompra}
                  {p.sku ? ` · código interno ${p.sku}` : ""} · última compra{" "}
                  {p.ultimaCompra.toLocaleDateString("es-MX")}
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-4 font-semibold">Evidencia</p>
        <ul className="mt-1 space-y-1 text-gris">
          {evidencias(a)
            .filter(
              (ev, i, l) => l.findIndex((x) => x.detalle === ev.detalle) === i,
            )
            .map((ev, i) => (
              <li key={i}>
                {new Date(ev.fecha).toLocaleDateString("es-MX")} · {ev.detalle}
                {ev.fuente ? ` · ${ev.fuente}` : ""}
              </li>
            ))}
        </ul>
      </details>
    </div>
  );
}
