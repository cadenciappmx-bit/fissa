"use client";

import { enviarSinReiniciar } from "@/components/enviar";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Aviso, Boton, Etiqueta, estiloLista, estiloRenglon } from "@/components/ui";
import { Icono } from "@/components/sistema/iconos";
import type { Pregunta } from "@/lib/compras/identificar";
import {
  buscarArticulo,
  buscarClavesSat,
  confirmarEmpaqueAccion,
  decidirLoteAccion,
  guardarPrecioArticulo,
  importarXml,
  responderAccion,
  vincularGtinAccion,
  type EstadoProductos,
} from "./acciones";

const entrada = "w-full rounded-xl border border-linea bg-white px-3 py-2.5 text-base outline-none focus:border-verde focus:ring-2 focus:ring-menta";

function Mensaje({ estado }: { estado: EstadoProductos }) {
  if (estado.error) return <Aviso tipo="error">{estado.error}</Aviso>;
  if (estado.ok) return <Aviso>{estado.ok}</Aviso>;
  return null;
}

// ───────── Traer de mis compras ─────────

export function ImportarCompras() {
  const [estado, accion, pendiente] = useActionState<EstadoProductos, FormData>(importarXml, {});
  const r = estado.resumen;
  return (
    <form action={accion} className="space-y-3">
      <label className="block rounded-xl border-2 border-dashed border-linea bg-hueso p-4 text-sm hover:border-verde">
        <span className="block font-semibold text-tinta">Elige los XML de tus facturas de compra</span>
        <span className="block text-gris">Hasta 30 a la vez. Las compras repetidas no se cuentan dos veces.</span>
        <input type="file" name="xml" accept=".xml,text/xml,application/xml" multiple required className="mt-3 block w-full text-sm" />
      </label>
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Leyendo tus compras…" : "Traer de mis compras"}
      </Boton>
      <Mensaje estado={estado} />
      {r && (
        <div className="rounded-xl bg-menta p-4 text-sm" role="status">
          <p className="font-semibold">
            {r.articulos} {r.articulos === 1 ? "artículo" : "artículos"} de {r.conceptos} renglones
          </p>
          <ul className="mt-1 space-y-0.5 text-tinta">
            {r.reutilizados > 0 && <li>{r.reutilizados === 1 ? "1 ya lo tenías resuelto" : `${r.reutilizados} ya los tenías resueltos`}: no te preguntamos nada.</li>}
            {r.porLote > 0 && <li>{r.porLote === 1 ? "1 solo necesita que confirmes que lo vendes igual." : `${r.porLote} solo necesitan que confirmes que los vendes igual.`}</li>}
            {r.conPregunta > 0 && <li>{r.conPregunta === 1 ? "1 necesita un dato del empaque." : `${r.conPregunta} necesitan un dato del empaque.`}</li>}
            {r.serviciosGasto > 0 && <li>{r.serviciosGasto === 1 ? "1 era un servicio o gasto de la compra (envío, etc.): no se agrega." : `${r.serviciosGasto} eran servicios o gastos de la compra (envío, etc.): no se agregan.`}</li>}
          </ul>
        </div>
      )}
      {estado.archivos?.some((a) => a.resultado !== "importada") && (
        <ul className="space-y-1 text-sm">
          {estado.archivos
            .filter((a) => a.resultado !== "importada")
            .map((a) => (
              <li key={a.archivo} className={a.resultado === "repetida" ? "text-gris" : "text-error"}>
                {a.archivo}: {a.resultado === "repetida" ? "ya la habías subido." : a.error}
              </li>
            ))}
        </ul>
      )}
    </form>
  );
}

// ───────── Escanear o escribir ─────────

type Detector = { detect(fuente: CanvasImageSource): Promise<{ rawValue: string }[]> };

export function BuscarOEscanear() {
  const [estado, accion, pendiente] = useActionState<EstadoProductos, FormData>(buscarArticulo, {});
  const [texto, setTexto] = useState("");
  const [camara, setCamara] = useState<"apagada" | "encendida" | "sin-soporte" | "sin-permiso">("apagada");
  const [foto, setFoto] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const flujo = useRef<MediaStream | null>(null);

  // La foto solo se muestra aquí para ayudarte a escribir; no se sube ni se guarda.
  useEffect(() => () => void (foto && URL.revokeObjectURL(foto)), [foto]);
  useEffect(() => () => flujo.current?.getTracks().forEach((t) => t.stop()), []);

  async function encender() {
    const Clase = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    if (!Clase || !navigator.mediaDevices?.getUserMedia) return setCamara("sin-soporte");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      flujo.current = s;
      setCamara("encendida");
      const v = video.current!;
      v.srcObject = s;
      await v.play();
      const detector = new Clase({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "itf"] });
      const leer = async () => {
        if (!flujo.current) return;
        const [hallado] = await detector.detect(v).catch(() => []);
        if (hallado?.rawValue && /^\d{8,14}$/.test(hallado.rawValue)) {
          setTexto(hallado.rawValue);
          apagar();
          setTimeout(() => formulario.current?.requestSubmit(), 0);
        } else requestAnimationFrame(leer);
      };
      requestAnimationFrame(leer);
    } catch {
      setCamara("sin-permiso");
    }
  }
  function apagar() {
    flujo.current?.getTracks().forEach((t) => t.stop());
    flujo.current = null;
    setCamara("apagada");
  }

  return (
    <div className="space-y-3">
      <form ref={formulario} action={accion} className="flex flex-col gap-2 sm:flex-row">
        <label className="flex-1">
          <span className="sr-only">Nombre del producto o código de barras</span>
          <input
            name="texto"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Nombre del producto o código de barras"
            autoComplete="off"
            enterKeyHint="search"
            className={entrada}
          />
        </label>
        <Boton type="submit" disabled={pendiente}>
          {pendiente ? "Buscando…" : "Identificar"}
        </Boton>
      </form>
      <p className="text-xs text-gris">Con un lector de códigos conectado, solo escanea: el código se escribe aquí y se busca solo.</p>
      <div className="flex flex-wrap gap-2">
        {camara === "encendida" ? (
          <Boton type="button" variante="secundario" onClick={apagar}>
            Apagar cámara
          </Boton>
        ) : (
          <Boton type="button" variante="secundario" onClick={encender}>
            Escanear con la cámara
          </Boton>
        )}
        <label className="inline-flex cursor-pointer items-center rounded-xl border border-linea bg-white px-4 py-2.5 text-sm font-semibold hover:border-verde hover:text-verde">
          Fotografiar la etiqueta
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) setFoto(URL.createObjectURL(f));
            }}
          />
        </label>
      </div>
      <video ref={video} muted playsInline className={camara === "encendida" ? "w-full max-w-sm rounded-xl" : "hidden"} />
      {camara === "sin-soporte" && <Aviso tipo="aviso">Este navegador no lee códigos con la cámara. Escribe el código o el nombre del producto.</Aviso>}
      {camara === "sin-permiso" && <Aviso tipo="aviso">No diste permiso para usar la cámara. Puedes escribir el código o el nombre.</Aviso>}
      {foto && (
        <div className="space-y-2 rounded-xl bg-hueso p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={foto} alt="Foto de la etiqueta" className="max-h-56 rounded-lg" />
          <p className="text-sm text-gris">Escribe arriba el nombre genérico que dice la etiqueta (por ejemplo «crema hidratante para pies»). La foto no se sube ni se guarda.</p>
          <Boton type="button" variante="fantasma" onClick={() => setFoto(null)}>
            Quitar foto
          </Boton>
        </div>
      )}
      <Mensaje estado={estado} />
    </div>
  );
}

// ───────── Lote: «¿Los vendes tal como los compras?» ─────────

export type ArticuloLote = { id: string; nombre: string; compra: string; precioAnterior: number | null };

export function Lote({ titulo, articulos, opciones }: { titulo: string; articulos: ArticuloLote[]; opciones: { etiqueta: string; valor: string }[] }) {
  const [estado, accion, pendiente] = useActionState<EstadoProductos, FormData>(decidirLoteAccion, {});
  const [excepciones, setExcepciones] = useState<Record<string, string>>({});
  const [precios, setPrecios] = useState<Record<string, string>>(Object.fromEntries(articulos.map((a) => [a.id, a.precioAnterior ? String(a.precioAnterior) : ""])));
  const datos = (decision: string) =>
    JSON.stringify({
      articuloIds: articulos.map((a) => a.id),
      decision,
      excepciones: Object.fromEntries(Object.entries(excepciones).filter(([, v]) => v && v !== decision)),
      precios: Object.fromEntries(Object.entries(precios).map(([k, v]) => [k, v.trim() ? Number(v.replace(/[$,\s]/g, "")) || null : null])),
    });
  return (
    <form action={accion} className="space-y-3">
      <div>
        <h3 className="font-semibold">{titulo}</h3>
        <p className="text-sm text-gris">¿Los vendes tal como los compras? Si alguno es distinto, cámbialo en su renglón.</p>
      </div>
      <ul className="divide-y divide-linea rounded-xl border border-linea">
        {articulos.map((a) => (
          <li key={a.id} className="grid gap-2 p-3 sm:grid-cols-[1fr_auto_auto] sm:items-center">
            <div className="min-w-0">
              <p className="font-medium">{a.nombre}</p>
              <p className="text-xs text-gris">{a.compra}</p>
            </div>
            <label className="text-sm">
              <span className="sr-only">Precio de venta de {a.nombre}</span>
              <span className="flex items-center rounded-xl border border-linea bg-white">
                <span className="pl-3 text-gris">$</span>
                <input
                  inputMode="decimal"
                  value={precios[a.id]}
                  onChange={(e) => setPrecios({ ...precios, [a.id]: e.target.value })}
                  placeholder="Precio de venta"
                  className="w-32 rounded-xl px-2 py-2 outline-none"
                />
              </span>
            </label>
            <select
              aria-label={`Cómo lo vendes: ${a.nombre}`}
              value={excepciones[a.id] ?? ""}
              onChange={(e) => setExcepciones({ ...excepciones, [a.id]: e.target.value })}
              className="rounded-xl border border-linea bg-white px-2 py-2 text-sm"
            >
              <option value="">Igual que el lote</option>
              {opciones.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.etiqueta}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      <p className="text-xs text-gris">El precio de compra nunca se usa como precio de venta. Si lo dejas vacío, lo pones al facturar.</p>
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" name="datos" value={datos("VENTA")} disabled={pendiente}>
          {pendiente ? "Guardando…" : articulos.length > 1 ? `Sí, vendo los ${articulos.length} igual` : "Sí, lo vendo igual"}
        </Boton>
        <Boton type="submit" name="datos" value={datos("USO_INTERNO")} variante="secundario" disabled={pendiente}>
          Los uso en consulta
        </Boton>
      </div>
      <Mensaje estado={estado} />
    </form>
  );
}

// ───────── Una pregunta concreta ─────────

export function PreguntaArticulo({ articuloId, pregunta, conPrecio = false }: { articuloId: string; pregunta: Pregunta; conPrecio?: boolean }) {
  const [estado, accion, pendiente] = useActionState<EstadoProductos, FormData>(responderAccion, {});
  const [nombre, setNombre] = useState("");
  return (
    <form action={accion} className="space-y-3">
      <input type="hidden" name="articuloId" value={articuloId} />
      <div>
        <p className="font-semibold">{pregunta.texto}</p>
        {pregunta.ayuda && <p className="text-sm text-gris">{pregunta.ayuda}</p>}
      </div>
      {pregunta.tipo === "NOMBRE" && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre genérico del empaque" className={entrada} aria-label="Nombre genérico" />
          <Boton type="submit" name="valor" value={nombre} disabled={pendiente || nombre.trim().length < 2}>
            Guardar
          </Boton>
        </div>
      )}
      {conPrecio && (
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Precio de venta (opcional)</span>
          <span className="flex w-44 items-center rounded-xl border border-linea bg-white">
            <span className="pl-3 text-gris">$</span>
            <input name="precio" inputMode="decimal" placeholder="Sin precio" className="w-full rounded-xl px-2 py-2 outline-none" />
          </span>
        </label>
      )}
      {pregunta.tipo === "BUSCAR" && <ElegirClave pregunta={pregunta} pendiente={pendiente} />}
      <div className="flex flex-wrap gap-2">
        {pregunta.opciones.filter((o) => pregunta.tipo !== "BUSCAR" || !o.valor.startsWith("clave:")).map((o) => (
          <Boton
            key={o.valor}
            type="submit"
            name="valor"
            value={o.valor}
            variante={pregunta.sugerida === o.valor ? "primario" : "secundario"}
            disabled={pendiente}
          >
            {o.etiqueta}
            {pregunta.sugerida === o.valor && <span className="text-xs font-normal">· lo dice la descripción</span>}
          </Boton>
        ))}
      </div>
      <Mensaje estado={estado} />
    </form>
  );
}

/**
 * Elegir la clave en el catálogo del SAT: las sugerencias que salen del nombre y un buscador por palabras.
 * Cada renglón envía «clave:XXXXXXXX»; el servidor valida la clave y aplica el IVA que marca la ley para ella.
 */
function ElegirClave({ pregunta, pendiente }: { pregunta: Pregunta; pendiente: boolean }) {
  const iniciales = pregunta.opciones.filter((o) => o.valor.startsWith("clave:"));
  const [consulta, setConsulta] = useState("");
  const [resultados, setResultados] = useState<{ clave: string; descripcion: string }[] | null>(null);
  const [buscando, iniciar] = useTransition();
  const buscar = () => {
    const q = consulta.trim();
    if (q.length < 3) return;
    iniciar(async () => setResultados(await buscarClavesSat(q, pregunta.ambito)));
  };
  const lista = resultados ? resultados.map((r) => ({ etiqueta: r.descripcion, valor: `clave:${r.clave}`, clave: r.clave })) : iniciales;
  const medicina = pregunta.ambito === "51";
  return (
    <div className="space-y-3">
      {lista.length > 0 ? (
        <ul className={estiloLista} aria-label="Claves del catálogo del SAT">
          {lista.map((o) => (
            <li key={o.valor}>
              <button type="submit" name="valor" value={o.valor} disabled={pendiente} className={`${estiloRenglon} w-full text-left disabled:cursor-not-allowed disabled:opacity-55`}>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-tinta">{o.etiqueta}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-gris">
                    Clave {o.clave}
                    {!resultados && pregunta.sugerida === o.valor && <Etiqueta tono="verde">Coincide con el nombre</Etiqueta>}
                  </span>
                </span>
                <Icono nombre="ChevronRight" className="size-4 shrink-0 text-gris" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gris">
          {resultados
            ? "No encontramos claves con esas palabras. Prueba con el nombre genérico, sin marca ni medida."
            : medicina
              ? "Escribe el principio activo que dice el empaque para buscarlo."
              : "Escribe cómo se llama para buscarlo."}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={consulta}
          onChange={(e) => setConsulta(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              buscar();
            }
          }}
          placeholder={medicina ? "Ej. mupirocina" : "Ej. venda elástica"}
          className={entrada}
          aria-label="Buscar en el catálogo del SAT"
          maxLength={80}
        />
        <Boton type="button" variante="secundario" icono="Search" onClick={buscar} disabled={buscando || consulta.trim().length < 3}>
          {buscando ? "Buscando…" : "Buscar"}
        </Boton>
      </div>
      {resultados && iniciales.length > 0 && (
        <button type="button" className="text-sm text-verde underline-offset-2 hover:underline" onClick={() => setResultados(null)}>
          Ver las sugerencias otra vez
        </button>
      )}
    </div>
  );
}

export function ConfirmarEmpaque({ articuloId }: { articuloId: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoProductos, FormData>(confirmarEmpaqueAccion, {});
  return (
    <form action={accion}>
      <input type="hidden" name="articuloId" value={articuloId} />
      <Boton type="submit" variante="secundario" disabled={pendiente}>
        Confirmar con el empaque
      </Boton>
      <Mensaje estado={estado} />
    </form>
  );
}

export function VincularCodigo({ articuloId, gtin }: { articuloId: string; gtin: string | null }) {
  const [estado, accion, pendiente] = useActionState<EstadoProductos, FormData>(vincularGtinAccion, {});
  if (gtin) return <p className="text-sm">Código de barras: <span className="font-mono">{gtin}</span></p>;
  return (
    <form action={accion} className="space-y-2">
      <input type="hidden" name="articuloId" value={articuloId} />
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Código de barras del empaque que vendes</span>
        <span className="flex gap-2">
          <input name="gtin" inputMode="numeric" maxLength={14} placeholder="Escanéalo o escríbelo" className={entrada} />
          <Boton type="submit" variante="secundario" disabled={pendiente}>
            Vincular
          </Boton>
        </span>
      </label>
      <p className="text-xs text-gris">Vincula solo el código de la presentación que vendes. Un código válido no dice por sí solo qué es el producto.</p>
      <Mensaje estado={estado} />
    </form>
  );
}

export function PrecioArticulo({ articuloId, precio, presentacion }: { articuloId: string; precio: number | null; presentacion: string | null }) {
  const [estado, accion, pendiente] = useActionState<EstadoProductos, FormData>(guardarPrecioArticulo, {});
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="articuloId" value={articuloId} />
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Precio de venta</span>
        <span className="flex w-40 items-center rounded-xl border border-linea bg-white">
          <span className="pl-3 text-gris">$</span>
          <input name="precio" defaultValue={precio ?? ""} inputMode="decimal" placeholder="Sin precio" className="w-full rounded-xl px-2 py-2 outline-none" />
        </span>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Presentación</span>
        <input name="presentacion" defaultValue={presentacion ?? ""} placeholder="Ej. tubo 30 g" className="w-48 rounded-xl border border-linea px-3 py-2" />
      </label>
      <Boton type="submit" variante="secundario" disabled={pendiente}>
        Guardar
      </Boton>
      <Mensaje estado={estado} />
    </form>
  );
}
