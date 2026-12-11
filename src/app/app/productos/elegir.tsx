"use client";

import { useRef, useState } from "react";
import { Boton } from "@/components/ui";
import type { ConceptoUI } from "@/lib/facturacion/conceptos";
import { crearProducto, elegirProducto, sugerirProductos, type SugerenciaUI } from "./acciones";

const UNIDADES = [
  { clave: "H87", nombre: "Pieza" },
  { clave: "PR", nombre: "Par" },
  { clave: "XBX", nombre: "Caja" },
  { clave: "XPK", nombre: "Paquete" },
  { clave: "KGM", nombre: "Kilo" },
  { clave: "XTU", nombre: "Tubo" },
] as const;
type Unidad = (typeof UNIDADES)[number]["clave"];

const TIPOS = [
  { clave: "medicina", nombre: "Medicina", detalle: "IVA 0%" },
  { clave: "alimento", nombre: "Alimento sin preparar", detalle: "Fruta, verdura, despensa · IVA 0%" },
  { clave: "otro", nombre: "Otro producto", detalle: "IVA 16%" },
] as const;
type Tipo = (typeof TIPOS)[number]["clave"];

/** Búsqueda en palabras con espera corta; descarta respuestas viejas. */
function useSugerencias(desdeId: string | null) {
  const [texto, setTexto] = useState("");
  const [resultados, setResultados] = useState<SugerenciaUI[]>([]);
  const [buscando, setBuscando] = useState(false);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultima = useRef("");

  function buscar(valor: string, alLlegar?: (r: SugerenciaUI[]) => void) {
    setTexto(valor);
    ultima.current = valor;
    if (espera.current) clearTimeout(espera.current);
    if (valor.trim().length < 3) {
      setResultados([]);
      setBuscando(false);
      alLlegar?.([]);
      return;
    }
    setBuscando(true);
    espera.current = setTimeout(async () => {
      const r = await sugerirProductos(valor, desdeId);
      if (ultima.current !== valor) return;
      setResultados(r);
      setBuscando(false);
      alLlegar?.(r);
    }, 250);
  }
  return { texto, resultados, buscando, buscar };
}

const estiloChip = (activo: boolean) =>
  `rounded-xl border px-3 py-2 text-left text-sm ${activo ? "border-verde bg-menta" : "border-linea bg-white hover:border-verde"}`;

/**
 * Para un concepto que dice «Según …» (medicina, plantillas, estudio…): se elige en palabras
 * y queda guardado en el catálogo como producto propio, con su clave del SAT.
 */
export function ElegirQueEs({
  concepto,
  precio,
  onElegido,
}: {
  concepto: ConceptoUI;
  precio: number;
  onElegido: (c: ConceptoUI) => void;
}) {
  const { texto, resultados, buscando, buscar } = useSugerencias(concepto.id);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const pregunta = concepto.elegir!;

  async function elegir(clave: string, nombre?: string) {
    setGuardando(true);
    setError(null);
    const r = await elegirProducto({ desdeId: concepto.id, clave, nombre, precio });
    setGuardando(false);
    if (r.ok) onElegido(r.concepto);
    else setError(r.error);
  }

  return (
    <div className="space-y-2 rounded-lg border border-ambar bg-ambar-claro/60 p-3" aria-label={pregunta.pregunta} role="group">
      <p className="text-sm font-semibold">{pregunta.pregunta}</p>
      {pregunta.opciones.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {pregunta.opciones.map((o) => (
            <button key={o.clave} type="button" disabled={guardando} onClick={() => elegir(o.clave)} className={estiloChip(false)}>
              <span className="block font-medium">{o.nombre}</span>
              {o.detalle && <span className="block text-xs text-gris">{o.detalle}</span>}
            </button>
          ))}
        </div>
      )}
      <input
        type="search"
        value={texto}
        onChange={(e) => buscar(e.target.value)}
        placeholder={pregunta.opciones.length ? `¿Otra? Escríbela: ${pregunta.ejemplo}` : `Escríbelo: ${pregunta.ejemplo}`}
        aria-label={`Escribe qué es: ${concepto.nombre}`}
        className="w-full rounded-lg border border-linea bg-white px-3 py-2 text-sm outline-none focus:border-verde"
      />
      {buscando && <p className="text-xs text-gris">Buscando…</p>}
      {!buscando && texto.trim().length >= 3 && resultados.length === 0 && (
        <p className="text-xs text-gris">No encontramos nada parecido. Prueba con otra palabra, por ejemplo el nombre genérico.</p>
      )}
      {resultados.length > 0 && (
        <ul className="divide-y divide-linea rounded-lg border border-linea bg-white text-sm" aria-label="Lo que encontramos">
          {resultados.map((r) => (
            <li key={r.clave}>
              <button
                type="button"
                disabled={guardando}
                onClick={() => elegir(r.clave, texto.trim().length >= 3 ? texto : r.nombre)}
                className="block w-full px-3 py-2 text-left hover:bg-menta"
              >
                <span className="font-medium">{r.nombre}</span>
                <span className="block text-xs text-gris">Así lo registra el SAT: {r.descripcion}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-xs text-error">{error}</p>}
      <p className="text-xs text-gris">Lo guardamos en tu catálogo para que la próxima vez salga directo.</p>
    </div>
  );
}

/** Producto que no estaba en el catálogo: nombre → cómo lo registra el SAT → IVA → unidad. */
export function ProductoNuevo({ onCreado, onCancelar }: { onCreado: (c: ConceptoUI, precio: number) => void; onCancelar?: () => void }) {
  const { texto, resultados, buscando, buscar } = useSugerencias(null);
  const [elegida, setElegida] = useState<SugerenciaUI | null>(null);
  const [tipo, setTipo] = useState<Tipo | null>(null); // null: el que propone Fissa
  const [unidad, setUnidad] = useState<Unidad | null>(null);
  const [precio, setPrecio] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const tipoFinal: Tipo | null = elegida ? (tipo ?? elegida.tipo) : null;
  const unidadFinal = unidad ?? (elegida?.unidad as Unidad | undefined) ?? "H87";
  const ceroPermitido = elegida ? elegida.tipo !== "otro" : false;

  function escribir(valor: string) {
    setError(null);
    buscar(valor, (r) => {
      // Se propone la primera; el profesional puede escoger otra.
      setElegida(r[0] ?? null);
      setTipo(null);
      setUnidad(null);
    });
  }

  async function agregar() {
    if (!elegida || !tipoFinal) return;
    setGuardando(true);
    setError(null);
    const p = Number(precio.replace(/[$,\s]/g, "")) || 0;
    const r = await crearProducto({ nombre: texto, clave: elegida.clave, unidad: unidadFinal, tipo: tipoFinal, precio: p });
    setGuardando(false);
    if (r.ok) onCreado(r.concepto, p);
    else setError(r.error);
  }

  return (
    <div className="space-y-4 rounded-xl border border-verde/40 bg-hueso p-4" role="group" aria-label="Producto nuevo">
      <label className="block text-sm">
        <span className="mb-1 block font-semibold">¿Qué vendes?</span>
        <input
          value={texto}
          onChange={(e) => escribir(e.target.value)}
          placeholder="Por ejemplo: crema para pies, tobillera, avena"
          aria-label="Nombre del producto"
          autoFocus
          className="w-full rounded-lg border border-linea bg-white px-3 py-2 text-base outline-none focus:border-verde"
        />
      </label>

      {buscando && <p className="text-xs text-gris">Buscando cómo lo registra el SAT…</p>}
      {!buscando && texto.trim().length >= 3 && resultados.length === 0 && (
        <p className="text-sm text-gris">No encontramos nada parecido. Prueba con otra palabra (por ejemplo «vendas» en vez de «curitas»).</p>
      )}

      {resultados.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">¿Cuál se parece más?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {resultados.map((r) => (
              <button
                key={r.clave}
                type="button"
                role="radio"
                aria-checked={elegida?.clave === r.clave}
                onClick={() => {
                  setElegida(r);
                  setTipo(null);
                  setUnidad(null);
                }}
                className={estiloChip(elegida?.clave === r.clave)}
              >
                {r.descripcion}
              </button>
            ))}
          </div>
          <p className="text-xs text-gris">Así lo registra el SAT. En la factura sale con el nombre que escribiste.</p>
        </fieldset>
      )}

      {elegida && (
        <>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-semibold">¿Qué tipo de producto es?</legend>
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Tipo de producto">
              {TIPOS.map((t) => {
                const deshabilitado = t.clave !== "otro" && !ceroPermitido;
                return (
                  <button
                    key={t.clave}
                    type="button"
                    role="radio"
                    aria-checked={tipoFinal === t.clave}
                    disabled={deshabilitado}
                    onClick={() => setTipo(t.clave)}
                    className={`${estiloChip(tipoFinal === t.clave)} disabled:cursor-not-allowed disabled:opacity-40`}
                  >
                    <span className="block font-medium">{t.nombre}</span>
                    <span className="block text-xs text-gris">{t.detalle}</span>
                  </button>
                );
              })}
            </div>
            {!ceroPermitido && (
              <p className="text-xs text-gris">Lleva IVA del 16%: el 0% es solo para medicinas y alimentos sin preparar.</p>
            )}
            {tipoFinal === "alimento" && (
              <p className="text-xs text-gris">Si es bebida (jugo, refresco) o comida preparada, va al 16%: márcalo como «Otro producto».</p>
            )}
          </fieldset>

          <div className="flex flex-wrap items-end gap-4">
            <fieldset>
              <legend className="mb-1 text-sm font-semibold">Se vende por</legend>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Se vende por">
                {UNIDADES.map((u) => (
                  <button
                    key={u.clave}
                    type="button"
                    role="radio"
                    aria-checked={unidadFinal === u.clave}
                    onClick={() => setUnidad(u.clave)}
                    className={`rounded-full border px-3 py-1 text-sm ${unidadFinal === u.clave ? "border-verde bg-menta text-verde" : "border-linea bg-white"}`}
                  >
                    {u.nombre}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="text-sm">
              <span className="mb-1 block font-semibold">Precio</span>
              <span className="flex items-center rounded-lg border border-linea bg-white px-2">
                <span className="text-gris">$</span>
                <input
                  value={precio}
                  onChange={(e) => setPrecio(e.target.value)}
                  inputMode="decimal"
                  aria-label="Precio del producto nuevo"
                  className="w-24 px-1 py-1.5 outline-none"
                />
              </span>
            </label>
          </div>
        </>
      )}

      {error && <p className="text-sm text-error">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Boton type="button" onClick={agregar} disabled={!elegida || !tipoFinal || texto.trim().length < 2 || guardando}>
          {guardando ? "Agregando…" : "Agregar"}
        </Boton>
        {onCancelar && (
          <button type="button" onClick={onCancelar} className="text-sm font-semibold text-gris hover:underline">
            Cancelar
          </button>
        )}
        <span className="text-xs text-gris">Queda guardado en tu catálogo.</span>
      </div>
    </div>
  );
}
