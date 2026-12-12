"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { Aviso, Boton, Campo, Selector } from "@/components/ui";
import { MOTIVOS_EN_PALABRAS } from "@/lib/fiscal/cancelacion";
import { FORMAS_DE_PAGO } from "@/lib/fiscal/motor";
import {
  cancelarFacturaAccion,
  cancelarPagoAccion,
  facturarVentaAPaciente,
  mandarPagoPorCorreo,
  registrarPagoAccion,
  simularRespuestaCancelacion,
  type EstadoCaso,
} from "./casos";

const Resultado = ({ estado }: { estado: EstadoCaso }) => (
  <>
    {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
    {estado.ok && (
      <p role="status" className="text-sm text-verde">
        {estado.ok}
      </p>
    )}
  </>
);

export function FormularioVentaAPaciente({ id, pacientes }: { id: string; pacientes: { id: string; nombre: string; completo: boolean }[] }) {
  const [estado, accion, pendiente] = useActionState<EstadoCaso, FormData>(facturarVentaAPaciente, {});
  const [pacienteId, setPacienteId] = useState("");
  const elegido = pacientes.find((p) => p.id === pacienteId);
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Selector etiqueta="¿A qué paciente?" name="pacienteId" value={pacienteId} onChange={(e) => setPacienteId(e.target.value)} required>
        <option value="">Elige…</option>
        {pacientes.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nombre}
            {p.completo ? "" : " (faltan sus datos)"}
          </option>
        ))}
      </Selector>
      {elegido && !elegido.completo && <p className="text-sm text-gris">Le faltan sus datos fiscales: te damos un link para que los llene y se timbra sola.</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Boton type="submit" disabled={pendiente || !pacienteId}>
          {pendiente ? "Facturando…" : elegido && !elegido.completo ? "Pedirle sus datos" : "Facturársela"}
        </Boton>
        <Link href="/app/pacientes/nuevo" className="text-sm font-semibold text-verde hover:underline">
          + Paciente nuevo
        </Link>
      </div>
      <Resultado estado={estado} />
    </form>
  );
}

export function FormularioPago({ id, saldo, hoy, correo }: { id: string; saldo: number; hoy: string; correo: string | null }) {
  const [estado, accion, pendiente] = useActionState<EstadoCaso, FormData>(registrarPagoAccion, {});
  const [forma, setForma] = useState("");
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-3" aria-label="Registrar un pago">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo etiqueta="¿Cuánto te pagó?" name="monto" inputMode="decimal" defaultValue={saldo.toFixed(2)} required />
        <Campo etiqueta="¿Cuándo?" name="fecha" type="date" defaultValue={hoy} max={hoy} required />
        <Selector etiqueta="¿Cómo?" name="forma" value={forma} onChange={(e) => setForma(e.target.value)} required>
          <option value="">Elige…</option>
          {FORMAS_DE_PAGO.filter((f) => f.clave !== "pendiente").map((f) => (
            <option key={f.clave} value={f.clave}>
              {f.texto}
            </option>
          ))}
        </Selector>
      </div>
      {correo && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="correo" defaultChecked className="size-4 accent-verde" />
          Mandarle el comprobante a {correo}
        </label>
      )}
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Timbrando…" : "Registrar pago"}
      </Boton>
      <Resultado estado={estado} />
    </form>
  );
}

export function BotonCancelarPago({ pagoId, folio }: { pagoId: string; folio: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoCaso, FormData>(cancelarPagoAccion, {});
  return (
    <form
      action={accion}
      onSubmit={(e) => {
        if (!confirm(`¿Cancelar el comprobante de pago ${folio}? El monto vuelve a quedar pendiente.`)) e.preventDefault();
      }}
      className="inline"
    >
      <input type="hidden" name="pagoId" value={pagoId} />
      <button type="submit" disabled={pendiente} className="text-sm text-error hover:underline disabled:opacity-60">
        {pendiente ? "Cancelando…" : "Cancelar"}
      </button>
      {estado.error && <span className="ml-2 text-sm text-error">{estado.error}</span>}
    </form>
  );
}

export function FormularioCorreoPago({ pagoId, correo }: { pagoId: string; correo: string | null }) {
  const [estado, accion, pendiente] = useActionState<EstadoCaso, FormData>(mandarPagoPorCorreo, {});
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="pagoId" value={pagoId} />
      <Campo etiqueta="Mandar el comprobante a" name="correo" type="email" defaultValue={correo ?? ""} required className="min-w-56 flex-1" autoComplete="off" />
      <Boton type="submit" variante="secundario" disabled={pendiente}>
        {pendiente ? "Mandando…" : "Mandar"}
      </Boton>
      <div className="w-full">
        <Resultado estado={estado} />
      </div>
    </form>
  );
}

export function FormularioCancelar({ id, folio, limite }: { id: string; folio: string; limite: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoCaso, FormData>(cancelarFacturaAccion, {});
  const [motivo, setMotivo] = useState<string>("");
  return (
    <form
      action={accion}
      onSubmit={(e) => {
        e.preventDefault();
        if (motivo === "01") return;
        if (!confirm(`¿Cancelar la factura ${folio} ante el SAT? No se puede deshacer.`)) return;
        enviarSinReiniciar(accion)(e);
      }}
      className="space-y-3"
    >
      <input type="hidden" name="id" value={id} />
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">¿Por qué la cancelas?</legend>
        {MOTIVOS_EN_PALABRAS.map((m) => (
          <label
            key={m.motivo}
            className={`flex cursor-pointer gap-3 rounded-xl border px-4 py-3 ${motivo === m.motivo ? "border-verde bg-menta/40" : "border-linea"}`}
          >
            <input
              type="radio"
              name="motivo"
              value={m.motivo}
              checked={motivo === m.motivo}
              onChange={() => setMotivo(m.motivo)}
              className="mt-1 size-4 accent-verde"
            />
            <span>
              <span className="block font-medium">{m.titulo}</span>
              <span className="block text-sm text-gris">{m.detalle}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-gris">Se puede cancelar hasta el {limite}.</p>
      {motivo === "01" ? (
        <Link
          href={`/app/facturar?corrige=${id}`}
          className="inline-flex items-center rounded-xl bg-verde px-4 py-2.5 text-sm font-semibold text-white hover:bg-verde-oscuro"
        >
          Rehacer la factura
        </Link>
      ) : (
        <Boton type="submit" disabled={pendiente || !motivo} className="bg-error hover:bg-error/90">
          {pendiente ? "Cancelando…" : "Cancelar factura"}
        </Boton>
      )}
      <Resultado estado={estado} />
    </form>
  );
}

export function SimularRespuesta({ id }: { id: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoCaso, FormData>(simularRespuestaCancelacion, {});
  return (
    <form action={accion} className="flex flex-wrap gap-2">
      <input type="hidden" name="id" value={id} />
      <Boton type="submit" name="acepto" value="si" variante="secundario" disabled={pendiente}>
        Simular que el paciente aceptó
      </Boton>
      <Boton type="submit" name="acepto" value="no" variante="fantasma" disabled={pendiente}>
        Simular que la rechazó
      </Boton>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
    </form>
  );
}
