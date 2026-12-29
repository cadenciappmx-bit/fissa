"use client";

import { useActionState, useEffect, useState } from "react";
import { Avatar } from "@/components/sistema/avatar";
import { useAvisoBreve } from "@/components/sistema/avisos";
import { Icono } from "@/components/sistema/iconos";
import { enviarSinReiniciar } from "@/components/enviar";
import { Aviso, Boton, Campo, Selector } from "@/components/ui";
import { CopiarLink } from "../pacientes/formularios";
import { avisarPago, cambiar, cambiarContrasena, cancelar, invitar, quitarFoto, subirFoto, subirLogo, type EstadoConfig } from "./acciones";

function Mensaje({ estado }: { estado: EstadoConfig }) {
  if (estado.error) return <Aviso tipo="error">{estado.error}</Aviso>;
  if (estado.ok) return <p className="text-sm text-verde" role="status">{estado.ok}</p>;
  return null;
}

export function FormularioContrasena() {
  const [estado, accion, pendiente] = useActionState<EstadoConfig, FormData>(cambiarContrasena, {});
  return (
    <form action={accion} className="space-y-3" key={estado.ok}>
      <Campo etiqueta="Contraseña actual" name="actual" type="password" autoComplete="current-password" required />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nueva contraseña" name="nueva" type="password" autoComplete="new-password" ayuda="Al menos 8 caracteres." required />
        <Campo etiqueta="Repite la nueva" name="confirmar" type="password" autoComplete="new-password" required />
      </div>
      <Mensaje estado={estado} />
      <Boton type="submit" variante="secundario" disabled={pendiente}>
        {pendiente ? "Guardando…" : "Cambiar contraseña"}
      </Boton>
    </form>
  );
}

export function FormularioInvitar({ precioAdicional }: { precioAdicional: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoConfig, FormData>(invitar, {});
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nombre" name="nombre" autoComplete="off" required />
        <Campo etiqueta="Correo" name="email" type="email" autoComplete="off" required />
      </div>
      <Selector etiqueta="Qué va a hacer" name="rol" defaultValue="RECEPCION">
        <option value="RECEPCION">Recepción: pacientes y facturas (incluido en tu plan)</option>
        <option value="PROFESIONAL_ADICIONAL">Profesional adicional: todo menos la configuración ({precioAdicional} al mes más)</option>
      </Selector>
      <Mensaje estado={estado} />
      {estado.url && (
        <div className="space-y-1">
          <p className="text-sm text-gris">También puedes mandarle este link:</p>
          <CopiarLink url={estado.url} etiqueta="Link de la invitación" />
        </div>
      )}
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Invitando…" : "Mandar invitación"}
      </Boton>
    </form>
  );
}

export function BotonCambioUsuario({ usuarioId, cambio, texto, nombre }: { usuarioId: string; cambio: string; texto: string; nombre: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoConfig, FormData>(cambiar, {});
  return (
    <form action={accion} className="inline">
      <input type="hidden" name="usuario" value={usuarioId} />
      <input type="hidden" name="cambio" value={cambio} />
      <button
        type="submit"
        disabled={pendiente}
        aria-label={`${texto}: ${nombre}`}
        className="rounded-lg px-2 py-1 text-sm font-medium text-verde hover:bg-menta disabled:opacity-50"
        onClick={(e) => {
          if (cambio === "desactivar" && !confirm(`¿Desactivar a ${nombre}? Ya no podrá entrar a tu cuenta.`)) e.preventDefault();
        }}
      >
        {texto}
      </button>
      {estado.error && <span className="ml-2 text-sm text-error">{estado.error}</span>}
    </form>
  );
}

export function BotonCancelarInvitacion({ id, email }: { id: string; email: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoConfig, FormData>(cancelar, {});
  return (
    <form action={accion} className="inline">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pendiente} aria-label={`Cancelar invitación de ${email}`} className="rounded-lg px-2 py-1 text-sm font-medium text-gris hover:bg-hueso disabled:opacity-50">
        Cancelar
      </button>
      {estado.error && <span className="ml-2 text-sm text-error">{estado.error}</span>}
    </form>
  );
}

export function FormularioAvisoPago({ periodos, monto }: { periodos: { valor: string; texto: string }[]; monto: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoConfig, FormData>(avisarPago, {});
  if (estado.ok) return <p className="text-sm text-verde" role="status">{estado.ok}</p>;
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Selector etiqueta="Mes que pagaste" name="periodo" defaultValue={periodos[0]?.valor}>
          {periodos.map((p) => (
            <option key={p.valor} value={p.valor}>
              {p.texto}
            </option>
          ))}
        </Selector>
        <Campo etiqueta="Cuánto transferiste" name="monto" inputMode="decimal" defaultValue={monto} required />
        <Campo etiqueta="Referencia o rastreo" name="referencia" autoComplete="off" required />
      </div>
      <Mensaje estado={estado} />
      <Boton type="submit" variante="secundario" disabled={pendiente}>
        {pendiente ? "Enviando…" : "Ya transferí"}
      </Boton>
    </form>
  );
}

export function FormularioLogo({ tieneLogo }: { tieneLogo: boolean }) {
  const [estado, accion, pendiente] = useActionState<EstadoConfig, FormData>(subirLogo, {});
  return (
    <form action={accion} className="space-y-3" key={estado.ok}>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">{tieneLogo ? "Cambiar por otra imagen" : "Imagen de tu logo"}</span>
        <input type="file" name="logo" accept="image/png,image/jpeg" required className="block w-full" />
        <span className="mt-1 block text-gris">PNG o JPG de hasta 300 KB. Se ve mejor horizontal y con fondo transparente o blanco.</span>
      </label>
      <Mensaje estado={estado} />
      <Boton type="submit" variante="secundario" disabled={pendiente}>
        {pendiente ? "Subiendo…" : "Subir logo"}
      </Boton>
    </form>
  );
}

/** Foto de perfil: se ve en el avatar del menú. Se elige, se ve antes de guardarla y se puede quitar. */
export function FormularioFoto({ nombre, foto }: { nombre: string; foto: string | null }) {
  const avisar = useAvisoBreve();
  const [vista, setVista] = useState<string | null>(null);
  const [estado, accion, pendiente] = useActionState<EstadoConfig, FormData>(async (previo, form) => {
    const r = await subirFoto(previo, form);
    if (r.ok) {
      avisar(r.ok);
      setVista(null);
    }
    return r;
  }, {});
  useEffect(() => () => {
    if (vista) URL.revokeObjectURL(vista);
  }, [vista]);
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <Avatar nombre={nombre} foto={vista ?? foto} className="size-20 text-2xl" />
      <div className="min-w-0 flex-1 space-y-2.5">
        <form action={accion} className="flex flex-wrap items-center gap-2" key={estado.ok}>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-linea bg-white px-4 text-sm font-semibold shadow-tarjeta hover:border-verde/50 hover:text-verde focus-within:ring-2 focus-within:ring-verde/30">
            <Icono nombre="Camera" className="size-[18px]" />
            {foto || vista ? "Elegir otra foto" : "Elegir foto"}
            <input
              type="file"
              name="foto"
              accept="image/png,image/jpeg"
              required
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                setVista(f ? URL.createObjectURL(f) : null);
              }}
            />
          </label>
          {vista && (
            <Boton type="submit" disabled={pendiente} icono="Check">
              {pendiente ? "Guardando…" : "Guardar foto"}
            </Boton>
          )}
        </form>
        {foto && !vista && (
          <form action={quitarFoto}>
            <button type="submit" className="min-h-9 rounded-lg text-sm font-semibold text-gris hover:text-error">
              Quitar foto
            </button>
          </form>
        )}
        <p className="text-sm text-gris">PNG o JPG de hasta 300 KB. Sin foto, se ven tus iniciales.</p>
        {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      </div>
    </div>
  );
}
