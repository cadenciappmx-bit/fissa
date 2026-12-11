"use client";

import { useActionState, useRef, useState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { Aviso, Boton, Campo, Etiqueta, Selector } from "@/components/ui";
import { ETIQUETA_IVA } from "@/lib/fiscal/etiquetas";
import type { IvaMaestro, TipoConcepto } from "@/lib/fiscal/catalogo-parser";
import { sugerirProductos, type SugerenciaUI } from "../productos/acciones";
import { guardarConcepto, type EstadoConcepto } from "./acciones";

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
  /** Concepto general («Según …»): al facturar se pregunta qué es exactamente. */
  general: { pregunta: string; opciones: { nombre: string; clave: string; descripcion: string }[] } | null;
};

export function FormularioConcepto({ concepto: c, unidades }: { concepto: ConceptoCatalogo; unidades: { clave: string; nombre: string }[] }) {
  const [estado, accion, guardando] = useActionState<EstadoConcepto, FormData>(guardarConcepto, {});
  const [clave, setClave] = useState(c.claveSat);
  const [descripcion, setDescripcion] = useState<string | null>(c.descripcionClave);
  const [sinEstimulo, setSinEstimulo] = useState(!c.claveConEstimulo);
  const [cambiando, setCambiando] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [resultados, setResultados] = useState<SugerenciaUI[]>([]);
  const [activo, setActivo] = useState(c.activo);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const campos = estado.campos ?? {};

  function buscar(texto: string) {
    setBusqueda(texto);
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(async () => setResultados(texto.trim().length >= 3 ? await sugerirProductos(texto, c.id) : []), 250);
  }

  function elegir(nueva: string, desc: string, sinEstimuloNueva = false) {
    setClave(nueva);
    setDescripcion(desc);
    setSinEstimulo(sinEstimuloNueva);
    setBusqueda("");
    setResultados([]);
    setCambiando(false);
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
      <input type="hidden" name="claveSat" value={clave} />
      <div className="space-y-2 rounded-xl bg-hueso p-3 text-sm">
        {clave && descripcion ? (
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p>
              <span className="text-gris">Así lo registra el SAT: </span>
              <span className="font-medium">{descripcion}</span>
              <span className="ml-2 font-mono text-xs text-gris">{clave}</span>
              {sinEstimulo && <span className="block text-xs text-gris">En la frontera también va al 16% (el SAT no le da estímulo).</span>}
            </p>
            {!cambiando && (
              <button type="button" onClick={() => setCambiando(true)} className="font-semibold text-verde hover:underline">
                Cambiar
              </button>
            )}
          </div>
        ) : c.general ? (
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-gris">
              Es general: al facturarlo te preguntamos «{c.general.pregunta.replace(/[¿?]/g, "")}» y lo guardamos aparte con lo que elijas.
            </p>
            {!cambiando && (
              <button type="button" onClick={() => setCambiando(true)} className="font-semibold text-verde hover:underline">
                Elegir ya
              </button>
            )}
          </div>
        ) : (
          <p className="font-medium text-error">Falta decir qué es exactamente para poder facturarlo.</p>
        )}
        {campos.claveSat && <p className="text-error">{campos.claveSat}</p>}
        {(cambiando || (!clave && !c.general)) && (
          <div className="space-y-2">
            {c.general && c.general.opciones.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {c.general.opciones.map((o) => (
                  <button
                    key={o.clave}
                    type="button"
                    onClick={() => elegir(o.clave, o.descripcion)}
                    className="rounded-full border border-linea bg-white px-3 py-1 hover:border-verde"
                  >
                    {o.nombre}
                  </button>
                ))}
              </div>
            )}
            <input
              type="search"
              value={busqueda}
              onChange={(e) => buscar(e.target.value)}
              placeholder="Escribe qué es, por ejemplo «plantillas» o «ultrasonido»"
              aria-label={`Qué es exactamente: ${c.nombre}`}
              className="w-full rounded-lg border border-linea bg-white px-3 py-2 outline-none focus:border-verde"
            />
            {resultados.length > 0 && (
              <ul className="max-h-56 divide-y divide-linea overflow-y-auto rounded-lg border border-linea bg-white">
                {resultados.map((r) => (
                  <li key={r.clave}>
                    <button type="button" onClick={() => elegir(r.clave, r.descripcion, r.sinEstimulo)} className="block w-full px-3 py-1.5 text-left hover:bg-menta">
                      {r.descripcion}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {cambiando && (
              <button type="button" onClick={() => setCambiando(false)} className="text-xs font-semibold text-gris hover:underline">
                Dejarlo como estaba
              </button>
            )}
          </div>
        )}
      </div>
      {c.tipo === "PRODUCTO" && (
        <Selector etiqueta="Se vende por" name="unidad" defaultValue={c.unidad} error={campos.unidad} className="sm:max-w-xs">
          {unidades.map((u) => (
            <option key={u.clave} value={u.clave}>
              {u.nombre}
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
