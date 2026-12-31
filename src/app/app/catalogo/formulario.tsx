"use client";

import { enviarSinReiniciar } from "@/components/enviar";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Aviso, Boton, Etiqueta, Tarjeta } from "@/components/ui";
import type { PreguntaServicio } from "@/lib/catalogo/decision";
import {
  agregarServicioAccion,
  cambiarRespuestaAccion,
  confirmarServicioAccion,
  crearVarianteAccion,
  guardarConcepto,
  servicioPropioAccion,
  type EstadoCatalogo,
} from "./acciones";

function Mensaje({ estado }: { estado: EstadoCatalogo }) {
  if (estado.error) return <Aviso tipo="error">{estado.error}</Aviso>;
  if (estado.ok) return <p className="text-sm text-verde">{estado.ok}</p>;
  return null;
}

export type ConceptoCatalogo = {
  id: string;
  nombre: string;
  tipo: "SERVICIO" | "PRODUCTO";
  precio: number | null;
  precioConIva: boolean;
  favorito: boolean;
  activo: boolean;
  listo: boolean;
  motivo: string | null;
  faltantes: { texto: string; href?: string }[];
  pregunta: PreguntaServicio | null;
  porque: string[];
  nota: string | null;
  iva: string | null;
  articuloHref: string | null;
  /** Ya contestó y su respuesta lo mandó a revisión o lo bloqueó: puede cambiarla. */
  puedeCambiar: boolean;
};

const plano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Servicios y productos de la cuenta, con buscador que filtra sin recargar. */
export function ListaCatalogo({ filas, resolver }: { filas: ConceptoCatalogo[]; resolver: string | null }) {
  const [filtro, setFiltro] = useState("");
  const f = plano(filtro.trim());
  return (
    <div className="space-y-4">
      {filas.length > 6 && (
        <input
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
          placeholder="Buscar en mi catálogo"
          aria-label="Buscar en mi catálogo"
          className="w-full rounded-xl border border-linea bg-white px-3 py-2.5 outline-none focus:border-verde"
        />
      )}
      {(["SERVICIO", "PRODUCTO"] as const).map((tipo) => {
        const lista = filas.filter((x) => x.tipo === tipo && (!f || plano(x.nombre).includes(f)));
        return (
          <Tarjeta key={tipo} className="p-0">
            <div className="flex items-center justify-between p-5 pb-3">
              <h2 className="titulo-seccion">{tipo === "SERVICIO" ? "Servicios" : "Productos"}</h2>
              <span className="text-sm text-gris">{lista.length}</span>
            </div>
            {lista.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-gris">
                {tipo === "PRODUCTO" ? (
                  <>
                    ¿Vendes productos?{" "}
                    <Link href="/app/productos" className="text-verde underline">
                      Tráelos de tus compras, escanéalos o escríbelos
                    </Link>
                    .
                  </>
                ) : (
                  "Sin servicios."
                )}
              </p>
            ) : (
              <ul className="divide-y divide-linea border-t border-linea">
                {lista.map((c) => (
                  <FilaConcepto key={`${c.id}-${c.activo}`} c={c} abierto={resolver === c.id} />
                ))}
              </ul>
            )}
          </Tarjeta>
        );
      })}
    </div>
  );
}

export function FilaConcepto({ c, abierto }: { c: ConceptoCatalogo; abierto: boolean }) {
  const [estado, accion, pendiente] = useActionState<EstadoCatalogo, FormData>(guardarConcepto, {});
  const [variante, setVariante] = useState(false);
  return (
    <li id={`concepto-${c.id}`} className={`space-y-3 p-5 ${c.activo ? "" : "bg-hueso/60"} ${abierto ? "ring-2 ring-inset ring-verde" : ""}`}>
      <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
        <input type="hidden" name="id" value={c.id} />
        <label className="block">
          <span className="mb-1 block text-xs text-gris">{c.tipo === "SERVICIO" ? "Servicio" : "Producto"} · nombre en tu factura</span>
          <input name="nombre" defaultValue={c.nombre} className="w-full rounded-xl border border-linea px-3 py-2 font-medium outline-none focus:border-verde" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-gris">Precio{c.precioConIva ? " con IVA" : " antes de IVA"}</span>
          <span className="flex w-36 items-center rounded-xl border border-linea bg-white">
            <span className="pl-3 text-gris">$</span>
            <input name="precio" defaultValue={c.precio ?? ""} inputMode="decimal" placeholder="Sin precio" aria-label={`Precio de ${c.nombre}`} className="w-full rounded-xl px-2 py-2 outline-none" />
          </span>
        </label>
        <div className="flex gap-3 pb-2 text-sm">
          <label className="flex items-center gap-1">
            <input type="checkbox" name="favorito" defaultChecked={c.favorito} className="h-4 w-4 accent-verde" /> Favorito
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" name="activo" defaultChecked={c.activo} className="h-4 w-4 accent-verde" /> Lo ofrezco
          </label>
        </div>
        <Boton type="submit" variante="secundario" disabled={pendiente}>
          Guardar
        </Boton>
      </form>
      <Mensaje estado={estado} />

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {!c.activo ? (
          <Etiqueta>No lo ofreces</Etiqueta>
        ) : c.listo && !c.precio ? (
          <>
            <Etiqueta tono="ambar">Falta el precio{c.iva ? ` · IVA ${c.iva}` : ""}</Etiqueta>
            <span className="text-gris">Ponlo aquí o escríbelo en cada factura.</span>
          </>
        ) : c.listo ? (
          <Etiqueta tono="verde">Listo para facturar{c.iva ? ` · IVA ${c.iva}` : ""}</Etiqueta>
        ) : (
          <Etiqueta tono="ambar">Falta algo</Etiqueta>
        )}
        {!c.listo && c.motivo && (c.activo || c.puedeCambiar) && <span className="text-gris">{c.motivo}</span>}
      </div>
      {c.activo && !c.listo && c.pregunta && <PreguntaDeServicio key={c.pregunta.campo} id={c.id} pregunta={c.pregunta} />}
      {c.activo && !c.listo && !c.pregunta && c.faltantes.length > 0 && (
        <ul className="space-y-1 text-sm">
          {c.faltantes.map((f) => (
            <li key={f.texto}>
              {f.href && !f.href.startsWith("/app/catalogo") ? (
                <a href={f.href} className="text-verde underline">
                  {f.texto}
                </a>
              ) : (
                f.texto
              )}
            </li>
          ))}
        </ul>
      )}
      {!c.listo && c.puedeCambiar && <CambiarRespuesta id={c.id} />}
      {c.articuloHref && (
        <a href={c.articuloHref} className="text-sm text-verde">
          Ver el producto
        </a>
      )}

      <div className="flex flex-wrap gap-3 text-sm">
        <details className="text-gris">
          <summary className="cursor-pointer text-verde">Por qué se clasificó así</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {c.porque.map((l) => (
              <li key={l}>{l}</li>
            ))}
            {c.nota && <li>{c.nota}</li>}
          </ul>
        </details>
        <button type="button" onClick={() => setVariante(!variante)} className="text-verde">
          {variante ? "Cancelar variante" : "Agregar variante con otro precio"}
        </button>
      </div>
      {variante && <Variante id={c.id} nombre={c.nombre} />}
    </li>
  );
}

function CambiarRespuesta({ id }: { id: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoCatalogo, FormData>(cambiarRespuestaAccion, {});
  return (
    <form action={accion} className="flex items-center gap-2 text-sm">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pendiente} className="text-verde underline">
        Me equivoqué: cambiar mi respuesta
      </button>
      <Mensaje estado={estado} />
    </form>
  );
}

function Variante({ id, nombre }: { id: string; nombre: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoCatalogo, FormData>(crearVarianteAccion, {});
  return (
    <form action={accion} className="flex flex-wrap items-end gap-2 rounded-xl bg-hueso p-3">
      <input type="hidden" name="id" value={id} />
      <label className="block flex-1 text-sm">
        <span className="mb-1 block">Nombre de la variante</span>
        <input name="nombre" placeholder={`${nombre} a domicilio`} className="w-full rounded-xl border border-linea px-3 py-2" />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block">Precio</span>
        <input name="precio" inputMode="decimal" placeholder="Sin precio" className="w-32 rounded-xl border border-linea px-3 py-2" />
      </label>
      <Boton type="submit" disabled={pendiente}>
        Agregar
      </Boton>
      <div className="w-full">
        <Mensaje estado={estado} />
      </div>
    </form>
  );
}

export function PreguntaDeServicio({ id, pregunta }: { id: string; pregunta: PreguntaServicio }) {
  const [estado, accion, pendiente] = useActionState<EstadoCatalogo, FormData>(confirmarServicioAccion, {});
  return (
    <form action={accion} className="space-y-2 rounded-xl bg-menta p-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="campo" value={pregunta.campo} />
      <p className="font-medium">{pregunta.texto}</p>
      {pregunta.ayuda && <p className="text-sm text-gris">{pregunta.ayuda}</p>}
      <div className="flex flex-wrap gap-2">
        {pregunta.opciones.map((o) => (
          <Boton key={o.valor} type="submit" name="valor" value={o.valor} variante="secundario" disabled={pendiente}>
            {o.etiqueta}
          </Boton>
        ))}
      </div>
      <Mensaje estado={estado} />
    </form>
  );
}

export function AgregarServicio({ opciones }: { opciones: { id: string; nombre: string; sugerido: boolean }[] }) {
  const [estado, accion, pendiente] = useActionState<EstadoCatalogo, FormData>(agregarServicioAccion, {});
  if (!opciones.length) return null;
  return (
    <form action={accion} className="flex flex-wrap items-end gap-2">
      <label className="block flex-1 text-sm">
        <span className="mb-1 block font-medium">Agregar un servicio del catálogo</span>
        <select name="conceptoId" required defaultValue="" className="w-full rounded-xl border border-linea bg-white px-3 py-2.5">
          <option value="" disabled>
            Elige un servicio
          </option>
          {opciones.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nombre}
              {o.sugerido ? " (de tu profesión)" : ""}
            </option>
          ))}
        </select>
      </label>
      <Boton type="submit" variante="secundario" disabled={pendiente}>
        Agregar
      </Boton>
      <div className="w-full">
        <Mensaje estado={estado} />
      </div>
    </form>
  );
}

/** Un servicio que no está en la lista: entra al momento como «Otro servicio de salud» (16%). */
export function ServicioPropio() {
  const [estado, accion, pendiente] = useActionState<EstadoCatalogo, FormData>(servicioPropioAccion, {});
  return (
    <form action={accion} className="space-y-2">
      <label className="block text-sm">
        <span className="mb-1 block font-medium">¿Cobras un servicio que no está en la lista?</span>
        <span className="flex flex-wrap gap-2">
          <input name="nombre" required minLength={3} maxLength={120} placeholder="Ej. Acupuntura, taller de alimentación" className="min-w-0 flex-1 rounded-xl border border-linea px-3 py-2" />
          <Boton type="submit" variante="secundario" disabled={pendiente}>
            {pendiente ? "Agregando…" : "Agregar"}
          </Boton>
        </span>
      </label>
      <p className="text-sm text-gris">
        Entra al momento y va al 16%. Si es otra forma de un servicio que ya tienes (otra duración o a domicilio), mejor usa «Agregar variante con otro precio» en ese servicio: conserva su IVA. Los productos se agregan en Mis productos.
      </p>
      <Mensaje estado={estado} />
    </form>
  );
}
