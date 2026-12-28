"use client";

import { useActionState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { Aviso, Boton, Campo, Selector } from "@/components/ui";
import { alargarPrueba, borrarPago, guardarNota, guardarPago, responder, type EstadoCliente } from "./clientes-acciones";

function Mensaje({ estado }: { estado: EstadoCliente }) {
  if (estado.error) return <Aviso tipo="error">{estado.error}</Aviso>;
  if (estado.ok) return <p className="text-sm text-verde" role="status">{estado.ok}</p>;
  return null;
}

export function FormularioPago(p: { profesionalId: string; periodos: { valor: string; texto: string }[]; monto: string; hoy: string; aviso?: { id: string; periodo?: string; monto?: number; referencia?: string } }) {
  const [estado, accion, pendiente] = useActionState<EstadoCliente, FormData>(guardarPago, {});
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-3">
      <input type="hidden" name="profesionalId" value={p.profesionalId} />
      {p.aviso && <input type="hidden" name="avisoId" value={p.aviso.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Selector etiqueta="Mes" name="periodo" defaultValue={p.aviso?.periodo ?? p.periodos[0]?.valor}>
          {p.periodos.map((x) => (
            <option key={x.valor} value={x.valor}>
              {x.texto}
            </option>
          ))}
        </Selector>
        <Campo etiqueta="Monto" name="monto" inputMode="decimal" defaultValue={p.aviso?.monto?.toFixed(2) ?? p.monto} ayuda="0 = cortesía" required />
        <Campo etiqueta="Fecha del pago" name="fecha" type="date" defaultValue={p.hoy} required />
        <Campo etiqueta="Referencia" name="referencia" defaultValue={p.aviso?.referencia} maxLength={60} />
      </div>
      <Campo etiqueta="Nota interna" name="nota" maxLength={300} />
      <Mensaje estado={estado} />
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Guardando…" : p.aviso ? "Confirmar este pago" : "Registrar pago"}
      </Boton>
    </form>
  );
}

export function BotonQuitarPago({ profesionalId, periodo, texto }: { profesionalId: string; periodo: string; texto: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoCliente, FormData>(borrarPago, {});
  return (
    <form action={accion} className="inline">
      <input type="hidden" name="profesionalId" value={profesionalId} />
      <input type="hidden" name="periodo" value={periodo} />
      <button
        type="submit"
        disabled={pendiente}
        aria-label={`Quitar pago de ${texto}`}
        className="rounded-lg px-2 py-1 text-sm text-gris hover:bg-hueso disabled:opacity-50"
        onClick={(e) => {
          if (!confirm(`¿Quitar el pago de ${texto}?`)) e.preventDefault();
        }}
      >
        Quitar
      </button>
      {estado.error && <span className="ml-2 text-sm text-error">{estado.error}</span>}
    </form>
  );
}

export function FormularioPrueba({ profesionalId }: { profesionalId: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoCliente, FormData>(alargarPrueba, {});
  return (
    <form action={accion} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="profesionalId" value={profesionalId} />
      <Selector etiqueta="Extender la prueba" name="dias" defaultValue="15">
        {[7, 15, 30].map((d) => (
          <option key={d} value={d}>
            {d} días
          </option>
        ))}
      </Selector>
      <Boton type="submit" variante="secundario" disabled={pendiente}>
        Extender
      </Boton>
      <Mensaje estado={estado} />
    </form>
  );
}

export function FormularioNota({ profesionalId, nota }: { profesionalId: string; nota: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoCliente, FormData>(guardarNota, {});
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-2">
      <input type="hidden" name="profesionalId" value={profesionalId} />
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Nota interna (no la ve el cliente)</span>
        <textarea name="nota" defaultValue={nota} rows={3} maxLength={2000} className="w-full rounded-xl border border-linea bg-white px-3 py-2.5 text-base outline-none focus:border-verde focus:ring-2 focus:ring-menta" />
      </label>
      <Mensaje estado={estado} />
      <Boton type="submit" variante="secundario" disabled={pendiente}>
        Guardar nota
      </Boton>
    </form>
  );
}

export function FormularioRespuesta({ id }: { id: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoCliente, FormData>(responder, {});
  if (estado.ok) return <p className="text-sm text-verde" role="status">{estado.ok}</p>;
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <label className="block">
        <span className="sr-only">Respuesta</span>
        <textarea name="respuesta" required rows={3} maxLength={4000} placeholder="Tu respuesta (le llega por correo y la ve en Ayuda)" className="w-full rounded-xl border border-linea bg-white px-3 py-2.5 text-base outline-none focus:border-verde focus:ring-2 focus:ring-menta" />
      </label>
      <Mensaje estado={estado} />
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Enviando…" : "Responder"}
      </Boton>
    </form>
  );
}
