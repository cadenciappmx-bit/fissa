"use client";

import { useActionState, useRef, useState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { Aviso, Boton, Campo, Etiqueta, Selector } from "@/components/ui";
import { ETIQUETA_IVA } from "@/lib/fiscal/etiquetas";
import type { IvaMaestro, TipoConcepto } from "@/lib/fiscal/catalogo-parser";
import type { ClaveProducto } from "@/lib/sat/claves";
import { consultarClaves, guardarConcepto, type EstadoConcepto } from "./acciones";

type ConceptoCatalogo = {
  id: string;
  nombre: string;
  tipo: TipoConcepto;
  iva: IvaMaestro;
  ivaMaestro: IvaMaestro;
  precio: number;
  precioConIva: boolean;
  claveSat: string;
  descripcionClave: string | null;
  claveConEstimulo: boolean;
  unidad: string;
  frecuente: boolean;
  activo: boolean;
  porVerificar: string | null;
  ayudaClave: string | null;
};

export function FormularioConcepto({ concepto: c, unidades }: { concepto: ConceptoCatalogo; unidades: { clave: string; nombre: string }[] }) {
  const [estado, accion, guardando] = useActionState<EstadoConcepto, FormData>(guardarConcepto, {});
  const [clave, setClave] = useState(c.claveSat);
  const [descripcion, setDescripcion] = useState<string | null>(c.descripcionClave);
  const [sinEstimulo, setSinEstimulo] = useState(!c.claveConEstimulo);
  const [busqueda, setBusqueda] = useState("");
  const [resultados, setResultados] = useState<ClaveProducto[]>([]);
  const [activo, setActivo] = useState(c.activo);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const campos = estado.campos ?? {};

  async function revisarClave(valor: string) {
    setClave(valor);
    setDescripcion(null);
    if (/^\d{8}$/.test(valor)) {
      const [encontrada] = await consultarClaves(valor);
      setDescripcion(encontrada ? encontrada.descripcion : "");
      setSinEstimulo(encontrada ? !encontrada.estimuloFronterizo : false);
    }
  }

  function buscar(texto: string) {
    setBusqueda(texto);
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(async () => setResultados(texto.trim().length >= 3 ? await consultarClaves(texto) : []), 250);
  }

  return (
    <form onSubmit={enviarSinReiniciar(accion)} className="space-y-4" noValidate>
      <input type="hidden" name="id" value={c.id} />
      <div className="flex flex-wrap items-center gap-2">
        <Etiqueta tono="verde">{c.ivaMaestro === "VARIABLE" ? ETIQUETA_IVA[c.iva] + " (elegido)" : `IVA ${ETIQUETA_IVA[c.iva]}`}</Etiqueta>
        {c.porVerificar && <Etiqueta tono="ambar">Por verificar</Etiqueta>}
        {!activo && <Etiqueta>No lo ofreces</Etiqueta>}
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
        <Campo etiqueta="Nombre en la factura" name="nombre" defaultValue={c.nombre} error={campos.nombre} />
        <Campo etiqueta="Precio" name="precio" inputMode="decimal" defaultValue={c.precio ? String(c.precio) : ""} error={campos.precio} />
      </div>
      {c.ivaMaestro === "VARIABLE" && (
        <Selector etiqueta="IVA de este estudio" name="iva" defaultValue={c.iva === "VARIABLE" ? "" : c.iva} error={campos.iva}>
          <option value="">Elige</option>
          <option value="TASA_16">16%</option>
          <option value="EXENTO">Exento (lo presta y factura un médico)</option>
        </Selector>
      )}
      <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <Campo
          etiqueta="Clave del SAT"
          name="claveSat"
          value={clave}
          onChange={(e) => revisarClave(e.target.value.replace(/\D/g, "").slice(0, 8))}
          inputMode="numeric"
          error={campos.claveSat}
          aria-describedby={`clave-${c.id}`}
        />
        <div id={`clave-${c.id}`} className="pt-6 text-sm">
          {descripcion ? (
            <p className="text-tinta">
              {descripcion}
              {sinEstimulo && <span className="block text-gris">Sin estímulo fronterizo: va al 16% también en la frontera.</span>}
            </p>
          ) : descripcion === "" ? (
            <p className="text-error">No está en el catálogo del SAT.</p>
          ) : !clave ? (
            <p className="text-tinta">Sin clave no se puede facturar.</p>
          ) : null}
        </div>
      </div>
      {(!clave || busqueda) && (
        <div className="space-y-2 rounded-xl bg-hueso p-3">
          {c.ayudaClave && <p className="text-sm text-gris">{c.ayudaClave}</p>}
          <input
            type="search"
            value={busqueda}
            onChange={(e) => buscar(e.target.value)}
            placeholder="Busca la clave por palabra, por ejemplo «plantillas»"
            aria-label={`Buscar clave del SAT para ${c.nombre}`}
            className="w-full rounded-lg border border-linea bg-white px-3 py-2 text-sm outline-none focus:border-verde"
          />
          {resultados.length > 0 && (
            <ul className="max-h-48 overflow-y-auto rounded-lg border border-linea bg-white text-sm">
              {resultados.map((r) => (
                <li key={r.clave}>
                  <button
                    type="button"
                    onClick={() => {
                      setClave(r.clave);
                      setDescripcion(r.descripcion);
                      setSinEstimulo(!r.estimuloFronterizo);
                      setBusqueda("");
                      setResultados([]);
                    }}
                    className="block w-full px-3 py-1.5 text-left hover:bg-menta"
                  >
                    <span className="font-mono">{r.clave}</span> · {r.descripcion}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {c.tipo === "PRODUCTO" && (
        <Selector etiqueta="Se vende por" name="unidad" defaultValue={c.unidad} error={campos.unidad} className="sm:max-w-xs">
          {unidades.map((u) => (
            <option key={u.clave} value={u.clave}>
              {u.nombre} ({u.clave})
            </option>
          ))}
        </Selector>
      )}
      {c.porVerificar && <p className="rounded-lg bg-ambar-claro px-3 py-2 text-sm">{c.porVerificar}</p>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="precioConIva" defaultChecked={c.precioConIva} className="accent-verde" />
          El precio incluye IVA
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="activo" checked={activo} onChange={(e) => setActivo(e.target.checked)} className="accent-verde" />
          Lo ofrezco
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="frecuente" defaultChecked={c.frecuente} disabled={!activo} className="accent-verde" />
          Lo uso seguido
        </label>
        <div className="ml-auto flex items-center gap-3">
          {estado.ok && <span className="text-verde">Guardado</span>}
          <Boton type="submit" variante="secundario" disabled={guardando}>
            {guardando ? "Guardando…" : "Guardar"}
          </Boton>
        </div>
      </div>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
    </form>
  );
}
