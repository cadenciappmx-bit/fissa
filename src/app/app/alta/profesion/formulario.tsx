"use client";

import { useActionState, useState } from "react";
import { Aviso, Boton, Campo, Etiqueta, Selector, Tarjeta } from "@/components/ui";
import type { PreguntaServicio } from "@/lib/catalogo/decision";
import type { Profesion } from "@/lib/profesiones";
import { PreguntaDeServicio } from "../../catalogo/formulario";
import { guardarPerfil, guardarServicios, type Estado } from "../acciones";
import { enviarSinReiniciar } from "@/components/enviar";

const TITULOS = [
  { valor: "MEDICO", texto: "Médico(a) con título" },
  { valor: "CIRUJANO_DENTISTA", texto: "Cirujano(a) dentista" },
  { valor: "OTRO", texto: "Otro título profesional (licenciatura)" },
  { valor: "SIN_TITULO", texto: "Sin título profesional" },
];

export function FormularioPerfil({ profesiones, actual, titulo, cedula }: { profesiones: Profesion[]; actual: string; titulo: string | null; cedula: string | null }) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(guardarPerfil, {});
  return (
    <Tarjeta>
      <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-4">
        <div>
          <h2 className="titulo-seccion">Tu profesión</h2>
          <p className="text-sm text-gris">Con tu profesión te proponemos tus servicios. Tu título y cédula deciden si un servicio puede ir exento.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Selector etiqueta="Profesión" name="profesion" defaultValue={actual}>
            {profesiones.map((p) => (
              <option key={p.clave} value={p.clave}>
                {p.nombre}
              </option>
            ))}
          </Selector>
          <Selector etiqueta="Título" name="titulo" defaultValue={titulo ?? ""} error={estado.campos?.titulo}>
            <option value="">Elige</option>
            {TITULOS.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.texto}
              </option>
            ))}
          </Selector>
          <Campo etiqueta="Cédula profesional" name="cedula" defaultValue={cedula ?? ""} inputMode="numeric" placeholder="Opcional" error={estado.campos?.cedula} ayuda="Sirve para que tus pacientes deduzcan." />
        </div>
        {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
        {estado.ok && <p className="text-sm text-verde">Guardado. Si cambiaste de profesión, agregamos sus servicios; no se borró nada.</p>}
        <Boton type="submit" variante="secundario" disabled={pendiente}>
          {pendiente ? "Guardando…" : "Guardar profesión"}
        </Boton>
      </form>
    </Tarjeta>
  );
}

type Servicio = {
  id: string;
  nombre: string;
  precio: number | null;
  activo: boolean;
  favorito: boolean;
  pregunta: PreguntaServicio | null;
  pendiente: string | null;
  exento: boolean;
};

export function FormularioServicios(props: { precioConIva: boolean; vendeProductos: boolean | null; productosSugeridos: string[]; servicios: Servicio[] }) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(guardarServicios, {});
  const [activos, setActivos] = useState<Record<string, boolean>>(Object.fromEntries(props.servicios.map((s) => [s.id, s.activo])));
  // Si una respuesta quitó un servicio de la lista (va dentro de la consulta), la casilla lo refleja
  const [previos, setPrevios] = useState(props.servicios);
  if (previos !== props.servicios) {
    const cambiados = props.servicios.filter((s) => previos.find((p) => p.id === s.id)?.activo !== s.activo);
    setPrevios(props.servicios);
    if (cambiados.length) setActivos({ ...activos, ...Object.fromEntries(cambiados.map((s) => [s.id, s.activo])) });
  }
  const [vende, setVende] = useState<string>(props.vendeProductos === null ? "" : props.vendeProductos ? "si" : "no");
  return (
    <div className="space-y-4">
      <form id="servicios" action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-4">
        <Tarjeta>
          <h2 className="titulo-seccion">Tus servicios</h2>
          <p className="mt-1 text-sm text-gris">Pon tus precios y quita lo que no ofreces. La clave y el IVA los pone Fissa; solo te preguntamos lo que haga falta, una vez.</p>
          <label className="mt-4 flex items-start gap-3 rounded-xl bg-hueso p-3 text-sm">
            <input type="checkbox" name="precioConIva" defaultChecked={props.precioConIva} className="mt-0.5 h-4 w-4 accent-verde" />
            <span>
              <span className="font-medium">Mis precios ya incluyen IVA</span>
              <span className="block text-gris">Es lo que el paciente paga. Desmárcalo si tu precio es antes de IVA.</span>
            </span>
          </label>
        </Tarjeta>
        {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
        <Tarjeta className="p-0">
          <ul className="divide-y divide-linea">
            {props.servicios.map((s) => (
              <li key={s.id} className={`space-y-3 p-5 ${activos[s.id] ? "" : "bg-hueso/60"}`}>
                <div className="flex flex-wrap items-end gap-4">
                  <label className="block min-w-0 flex-1">
                    <span className="mb-1 block text-xs text-gris">Nombre en tu factura</span>
                    <input name={`nombre-${s.id}`} defaultValue={s.nombre} className="w-full rounded-xl border border-linea px-3 py-2 font-medium" />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs text-gris">Precio</span>
                    <span className="flex items-center rounded-xl border border-linea bg-white">
                      <span className="pl-3 text-gris">$</span>
                      <input name={`precio-${s.id}`} defaultValue={s.precio ?? ""} inputMode="decimal" placeholder="Sin precio" aria-label={`Precio de ${s.nombre}`} className="w-28 rounded-xl px-2 py-2 outline-none" />
                    </span>
                  </label>
                  <label className="flex items-center gap-2 pb-2 text-sm">
                    <input type="checkbox" name={`favorito-${s.id}`} defaultChecked={s.favorito} className="h-4 w-4 accent-verde" /> Favorito
                  </label>
                  <label className="flex items-center gap-2 pb-2 text-sm">
                    <input type="checkbox" name={`activo-${s.id}`} checked={activos[s.id]} onChange={(e) => setActivos({ ...activos, [s.id]: e.target.checked })} className="h-4 w-4 accent-verde" /> Lo ofrezco
                  </label>
                </div>
                {estado.campos?.[`precio-${s.id}`] && <p className="text-sm text-error">{estado.campos[`precio-${s.id}`]}</p>}
                {s.exento && <Etiqueta tono="verde">Exento de IVA</Etiqueta>}
                {activos[s.id] && s.pendiente && !s.pregunta && <p className="text-sm text-gris">{s.pendiente}</p>}
              </li>
            ))}
          </ul>
        </Tarjeta>

        <Tarjeta className="space-y-3">
          <h2 className="titulo-seccion">¿Vendes productos?</h2>
          {props.productosSugeridos.length > 0 && <p className="text-sm text-gris">Por ejemplo: {props.productosSugeridos.join(", ").toLowerCase()}.</p>}
          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" name="vendeProductos" value="si" checked={vende === "si"} onChange={() => setVende("si")} className="accent-verde" /> Sí
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="vendeProductos" value="no" checked={vende === "no"} onChange={() => setVende("no")} className="accent-verde" /> No, solo servicios
            </label>
          </div>
          {estado.campos?.vendeProductos && <p className="text-sm text-error">{estado.campos.vendeProductos}</p>}
          {vende === "si" && (
            <p className="rounded-xl bg-menta p-3 text-sm">
              Al terminar tu alta, en <strong>Mis productos</strong> podrás traerlos de tus compras (XML), escanear su código o escribir lo que dice el empaque. No tienes que buscar ninguna clave.
            </p>
          )}
        </Tarjeta>
      </form>

      {props.servicios.some((s) => activos[s.id] && s.pregunta) && (
        <Tarjeta className="space-y-3">
          <h2 className="titulo-seccion">Una pregunta por servicio</h2>
          {props.servicios
            .filter((s) => activos[s.id] && s.pregunta)
            .map((s) => (
              <div key={s.id} className="space-y-1">
                <p className="text-sm font-medium text-gris">{s.nombre}</p>
                <PreguntaDeServicio key={s.pregunta!.campo} id={s.id} pregunta={s.pregunta!} />
              </div>
            ))}
        </Tarjeta>
      )}

      <div className="flex justify-end">
        <Boton type="submit" form="servicios" disabled={pendiente}>
          {pendiente ? "Guardando…" : "Guardar y seguir"}
        </Boton>
      </div>
    </div>
  );
}
