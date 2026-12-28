import type { Metadata } from "next";
import Link from "next/link";
import { Aviso, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { indiceVigenteONulo } from "@/lib/catalogo/servidor";
import { UNIDADES_VENTA, type Pregunta } from "@/lib/compras/identificar";
import { metricas, PREGUNTA_REVENTA } from "@/lib/compras/servicio";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { BuscarOEscanear, ImportarCompras, Lote, PreguntaArticulo, ConfirmarEmpaque, type ArticuloLote } from "./componentes";

export const metadata: Metadata = { title: "Mis productos" };

export default async function Productos() {
  const { profesional } = await requerirProfesional("catalogo");
  const indice = await indiceVigenteONulo();
  const [articulos, proveedores, conceptos, expedientes, m] = await Promise.all([
    db.articulo.findMany({ where: { profesionalId: profesional.id }, orderBy: [{ actualizado: "desc" }] }),
    db.articuloProveedor.findMany({ where: { profesionalId: profesional.id }, orderBy: { ultimaCompra: "desc" } }),
    db.conceptoPersonal.findMany({ where: { profesionalId: profesional.id, articuloId: { not: null } }, select: { articuloId: true, precio: true, favorito: true, activo: true } }),
    db.solicitudRevision.findMany({ where: { profesionalId: profesional.id, articuloId: { not: null } }, orderBy: { creado: "desc" } }),
    metricas(db, profesional.id),
  ]);
  const proveedorDe = new Map<string, (typeof proveedores)[number]>();
  for (const p of proveedores) if (!proveedorDe.has(p.articuloId)) proveedorDe.set(p.articuloId, p);
  const conceptoDe = new Map(conceptos.map((c) => [c.articuloId!, c]));
  const expedienteDe = new Map<string, (typeof expedientes)[number]>();
  for (const e of expedientes) if (!expedienteDe.has(e.articuloId!)) expedienteDe.set(e.articuloId!, e);

  const familia = (id: string | null) => (id ? (indice?.concepto(id)?.nombre ?? id) : "Sin familia");
  const pregunta = (a: (typeof articulos)[number]) => a.pregunta as Pregunta | null;
  const enLote = articulos.filter((a) => a.estado === "PREGUNTA" && pregunta(a)?.tipo === "REVENTA");
  const conPregunta = articulos.filter((a) => a.estado === "PREGUNTA" && pregunta(a) && pregunta(a)!.tipo !== "REVENTA");
  const borradores = articulos.filter((a) => a.estado === "BORRADOR");
  const enRevision = articulos.filter((a) => a.estado === "REVISION");
  const listos = articulos.filter((a) => a.estado === "IDENTIFICADO");
  const fuera = articulos.filter((a) => a.estado === "USO_INTERNO" || a.estado === "DESCARTADO");
  const resueltosHace = new Date();
  resueltosHace.setDate(resueltosHace.getDate() - 30);
  const resueltos = expedientes.filter((e) => e.estado === "RESUELTA" && e.resueltaEn && e.resueltaEn > resueltosHace);

  const lotes = new Map<string, ArticuloLote[]>();
  for (const a of enLote) {
    const p = proveedorDe.get(a.id);
    const c = conceptoDe.get(a.id);
    const lista = lotes.get(a.conceptoId ?? "") ?? [];
    lista.push({
      id: a.id,
      nombre: a.nombre,
      compra: p ? `${p.nombreProveedor ?? p.rfcProveedor} · compra por ${UNIDADES_VENTA[p.unidadCompra ?? ""]?.toLowerCase() ?? p.unidadCompra}` : "",
      precioAnterior: c?.precio ? Number(c.precio) : null,
    });
    lotes.set(a.conceptoId ?? "", lista);
  }
  const pendientes = enLote.length + conPregunta.length + borradores.length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-marca text-2xl font-semibold">Mis productos</h1>
        <p className="text-gris">Trae tus compras, escanea o escribe el producto. Fissa pone la clave; tú solo contestas lo que dice el empaque.</p>
      </header>
      {!indice && <Aviso tipo="aviso">Todavía no hay una edición del catálogo publicada. Podrás identificar productos en cuanto administración la publique.</Aviso>}

      {indice && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Tarjeta>
            <h2 className="mb-1 text-lg font-semibold">Traer de mis compras</h2>
            <p className="mb-3 text-sm text-gris">Sube los XML de las facturas de tus proveedores. No se guarda el archivo, solo lo necesario para reconocer cada producto.</p>
            <ImportarCompras />
          </Tarjeta>
          <Tarjeta>
            <h2 className="mb-1 text-lg font-semibold">Escanear o escribir</h2>
            <p className="mb-3 text-sm text-gris">Si el código ya está vinculado, aparece solo. Si no, escribe el nombre del empaque una vez.</p>
            <BuscarOEscanear />
          </Tarjeta>
        </div>
      )}

      {resueltos.length > 0 && (
        <Aviso titulo="Fissa resolvió tus revisiones">
          <ul className="list-disc pl-5">
            {resueltos.map((e) => (
              <li key={e.id}>
                {e.descripcion}: {e.respuesta}
              </li>
            ))}
          </ul>
        </Aviso>
      )}

      {pendientes > 0 && indice && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">
            Por contestar <Etiqueta tono="ambar">{pendientes}</Etiqueta>
          </h2>
          {[...lotes.entries()].map(([id, lista]) => (
            <Tarjeta key={id}>
              <Lote titulo={familia(id)} articulos={lista} opciones={PREGUNTA_REVENTA.opciones.filter((o) => o.valor !== "VENTA").map((o) => ({ ...o }))} />
            </Tarjeta>
          ))}
          {conPregunta.map((a) => (
            <Tarjeta key={a.id}>
              <p className="text-sm text-gris">
                <Link href={`/app/productos/${a.id}`} className="font-medium text-tinta underline-offset-2 hover:underline">
                  {a.nombre}
                </Link>{" "}
                · {a.motivo}
              </p>
              <div className="mt-3">
                <PreguntaArticulo articuloId={a.id} pregunta={pregunta(a)!} />
              </div>
            </Tarjeta>
          ))}
          {borradores.map((a) => (
            <Tarjeta key={a.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium">{a.nombre}</p>
                <p className="text-sm text-gris">{a.motivo}</p>
              </div>
              <ConfirmarEmpaque articuloId={a.id} />
            </Tarjeta>
          ))}
        </section>
      )}

      {enRevision.length > 0 && (
        <Tarjeta>
          <h2 className="text-lg font-semibold">Los revisa Fissa</h2>
          <p className="text-sm text-gris">No tienes que investigar nada: te avisamos al resolverlos. Mientras, puedes preparar facturas con lo demás.</p>
          <ul className="mt-3 divide-y divide-linea">
            {enRevision.map((a) => (
              <li key={a.id} className="py-2 text-sm">
                <Link href={`/app/productos/${a.id}`} className="font-medium hover:underline">
                  {a.nombre}
                </Link>
                <span className="text-gris"> · {expedienteDe.get(a.id)?.motivo ?? a.motivo}</span>
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}

      <Tarjeta className="p-0">
        <div className="flex items-center justify-between p-5 pb-3">
          <h2 className="text-lg font-semibold">Listos para facturar</h2>
          <span className="text-sm text-gris">{listos.length}</span>
        </div>
        {listos.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-gris">Aquí aparecerán tus productos ya identificados.</p>
        ) : (
          <ul className="divide-y divide-linea border-t border-linea">
            {listos.map((a) => {
              const c = conceptoDe.get(a.id);
              return (
                <li key={a.id}>
                  <Link href={`/app/productos/${a.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-hueso">
                    <span>
                      <span className="font-medium">{a.nombre}</span>
                      <span className="block text-sm text-gris">
                        {[a.presentacion, UNIDADES_VENTA[a.unidadVenta ?? ""] && `se vende por ${UNIDADES_VENTA[a.unidadVenta!].toLowerCase()}`].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="flex items-center gap-2 text-sm">
                      {c?.favorito && <Etiqueta tono="verde">Favorito</Etiqueta>}
                      {c?.precio ? pesos(Number(c.precio)) : <span className="text-gris">Sin precio</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Tarjeta>

      {fuera.length > 0 && (
        <details className="rounded-2xl border border-linea bg-white p-5 text-sm">
          <summary className="cursor-pointer font-semibold">No se venden ({fuera.length})</summary>
          <ul className="mt-2 space-y-1 text-gris">
            {fuera.map((a) => (
              <li key={a.id}>
                <Link href={`/app/productos/${a.id}`} className="hover:underline">
                  {a.nombre}
                </Link>{" "}
                · {a.estado === "USO_INTERNO" ? "lo usas en consulta" : "no lo vendes"}
              </li>
            ))}
          </ul>
        </details>
      )}

      {m.compras > 0 && (
        <p className="text-xs text-gris">
          De tus compras: {m.reutilizados} reconocidos sin preguntar, {m.porLote} confirmados por lote, {m.conPregunta} con una pregunta y {m.aRevision} a revisión.
          {m.sinVerificar > 0 && ` ${m.sinVerificar} compras sin verificar con el SAT (sirven para borradores).`}
        </p>
      )}
    </div>
  );
}
