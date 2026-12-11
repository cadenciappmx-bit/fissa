"use client";

import { useActionState, useState } from "react";
import { Aviso, Boton, Etiqueta, Selector, Tarjeta } from "@/components/ui";
import type { IvaMaestro, TipoConcepto } from "@/lib/fiscal/catalogo-parser";
import { ETIQUETA_IVA, ETIQUETA_TIPO, EXPLICACION_IVA } from "@/lib/fiscal/etiquetas";
import { pesos } from "@/lib/dinero";
import type { Profesion } from "@/lib/profesiones";
import { cambiarProfesion, guardarCatalogo, type Estado } from "../acciones";

export function CambiarProfesion({ profesiones, actual }: { profesiones: Profesion[]; actual: string }) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(cambiarProfesion, {});
  const [elegida, setElegida] = useState(actual);
  return (
    <Tarjeta>
      <form
        action={accion}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          if (!confirm("Tu catálogo se reemplaza por el de la nueva profesión. ¿Continuar?")) e.preventDefault();
        }}
      >
        <Selector etiqueta="Tu profesión" name="profesion" value={elegida} onChange={(e) => setElegida(e.target.value)} className="flex-1">
          {profesiones.map((p) => (
            <option key={p.clave} value={p.clave}>
              {p.nombre}
            </option>
          ))}
        </Selector>
        {elegida !== actual && (
          <Boton type="submit" variante="secundario" disabled={pendiente}>
            {pendiente ? "Cambiando…" : "Cambiar profesión"}
          </Boton>
        )}
      </form>
      {estado.error && (
        <div className="mt-3">
          <Aviso tipo="error">{estado.error}</Aviso>
        </div>
      )}
    </Tarjeta>
  );
}

type ConceptoForm = {
  id: string;
  nombre: string;
  tipo: TipoConcepto;
  iva: IvaMaestro;
  ivaMaestro: IvaMaestro;
  precio: number;
  activo: boolean;
  frecuente: boolean;
  porVerificar: boolean;
  nota: string | null;
};

function desglose(precio: number, iva: IvaMaestro, conIva: boolean): string | null {
  if (!precio || iva !== "TASA_16") return null;
  const base = conIva ? precio / 1.16 : precio;
  const total = conIva ? precio : precio * 1.16;
  return `El paciente paga ${pesos(total)}: ${pesos(base)} + IVA ${pesos(total - base)}`;
}

export function FormularioCatalogo(props: {
  profesion: string;
  precioConIva: boolean;
  conceptos: ConceptoForm[];
  partesDelServicio: { concepto: string; nota: string }[];
}) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(guardarCatalogo, {});
  const [conIva, setConIva] = useState(props.precioConIva);
  const [precios, setPrecios] = useState<Record<string, string>>(
    Object.fromEntries(props.conceptos.map((c) => [c.id, c.precio ? String(c.precio) : ""])),
  );
  const [activos, setActivos] = useState<Record<string, boolean>>(Object.fromEntries(props.conceptos.map((c) => [c.id, c.activo])));
  const [frecuentes, setFrecuentes] = useState<Record<string, boolean>>(Object.fromEntries(props.conceptos.map((c) => [c.id, c.frecuente])));
  const [ivaElegido, setIvaElegido] = useState<Record<string, string>>(
    Object.fromEntries(props.conceptos.map((c) => [c.id, c.ivaMaestro === "VARIABLE" && c.iva !== "VARIABLE" ? c.iva : ""])),
  );

  return (
    <form action={accion} className="space-y-4">
      <Tarjeta>
        <h2 className="text-lg font-semibold">Así facturas en {props.profesion.toLowerCase()}</h2>
        <p className="mt-1 text-sm text-gris">
          El IVA de cada concepto ya viene puesto según tu profesión. Tú solo pon tus precios y quita lo que no ofreces.
        </p>
        <label className="mt-4 flex items-start gap-3 rounded-xl bg-hueso p-3 text-sm">
          <input type="checkbox" name="precioConIva" checked={conIva} onChange={(e) => setConIva(e.target.checked)} className="mt-0.5 h-4 w-4 accent-verde" />
          <span>
            <span className="font-medium">Mis precios ya incluyen IVA</span>
            <span className="block text-gris">Es lo que el paciente paga. Desmárcalo si tu precio es antes de IVA.</span>
          </span>
        </label>
      </Tarjeta>

      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}

      <Tarjeta className="p-0">
        <ul className="divide-y divide-linea">
          {props.conceptos.map((c) => {
            const activo = activos[c.id];
            const ivaVisible = c.ivaMaestro === "VARIABLE" ? ((ivaElegido[c.id] || "VARIABLE") as IvaMaestro) : c.iva;
            const linea = desglose(Number(precios[c.id] || 0), ivaVisible, conIva);
            const errorPrecio = estado.campos?.[`precio-${c.id}`];
            return (
              <li key={c.id} className={`space-y-3 p-5 ${activo ? "" : "bg-hueso/60"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className={`font-medium ${activo ? "" : "text-gris line-through"}`}>{c.nombre}</p>
                    <p className="text-sm text-gris">
                      {ETIQUETA_TIPO[c.tipo]} · {EXPLICACION_IVA[ivaVisible]}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {c.porVerificar && <Etiqueta tono="ambar">Por verificar</Etiqueta>}
                    <Etiqueta tono="verde">IVA {ETIQUETA_IVA[ivaVisible]}</Etiqueta>
                  </div>
                </div>

                {activo && (
                  <div className="flex flex-wrap items-end gap-4">
                    <label className="block">
                      <span className="mb-1 block text-sm font-medium">Precio</span>
                      <span className="flex items-center rounded-xl border border-linea bg-white focus-within:border-verde">
                        <span className="pl-3 text-gris">$</span>
                        <input
                          name={`precio-${c.id}`}
                          inputMode="decimal"
                          value={precios[c.id]}
                          onChange={(e) => setPrecios({ ...precios, [c.id]: e.target.value })}
                          placeholder="0.00"
                          aria-label={`Precio de ${c.nombre}`}
                          aria-invalid={errorPrecio ? true : undefined}
                          className="w-32 rounded-xl px-2 py-2.5 outline-none"
                        />
                      </span>
                    </label>
                    {c.ivaMaestro === "VARIABLE" && (
                      <Selector
                        etiqueta="¿Cómo lo facturas?"
                        name={`iva-${c.id}`}
                        value={ivaElegido[c.id]}
                        onChange={(e) => setIvaElegido({ ...ivaElegido, [c.id]: e.target.value })}
                        error={estado.campos?.[`iva-${c.id}`]}
                      >
                        <option value="">Elige</option>
                        <option value="TASA_16">16%: toma de imágenes o gabinete</option>
                        <option value="EXENTO">Exento: diagnóstico de médico radiólogo</option>
                      </Selector>
                    )}
                    <label className="flex items-center gap-2 pb-3 text-sm">
                      <input
                        type="checkbox"
                        name={`frecuente-${c.id}`}
                        checked={frecuentes[c.id]}
                        onChange={(e) => setFrecuentes({ ...frecuentes, [c.id]: e.target.checked })}
                        className="h-4 w-4 accent-verde"
                      />
                      Lo uso seguido
                    </label>
                  </div>
                )}
                {errorPrecio && <p className="text-sm text-error">{errorPrecio}</p>}
                {activo && linea && <p className="text-sm text-gris">{linea}</p>}
                {activo && c.porVerificar && c.nota && <p className="rounded-lg bg-ambar-claro px-3 py-2 text-sm">{c.nota}</p>}

                <label className="flex items-center gap-2 text-sm text-gris">
                  <input
                    type="checkbox"
                    name={`activo-${c.id}`}
                    checked={activo}
                    onChange={(e) => setActivos({ ...activos, [c.id]: e.target.checked })}
                    className="h-4 w-4 accent-verde"
                  />
                  Lo ofrezco
                </label>
              </li>
            );
          })}
        </ul>
      </Tarjeta>

      {props.partesDelServicio.map((p) => (
        <Aviso key={p.concepto} titulo={`${p.concepto}: va dentro del precio del servicio`}>
          {p.nota}
        </Aviso>
      ))}

      <div className="flex justify-end">
        <Boton type="submit" disabled={pendiente}>
          {pendiente ? "Guardando…" : "Guardar y seguir"}
        </Boton>
      </div>
    </form>
  );
}
