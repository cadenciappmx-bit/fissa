"use client";

import { useActionState, useState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { CamposFiscales, type ValoresFiscales } from "@/components/campos-fiscales";
import { Aviso, Boton, Campo, Selector } from "@/components/ui";
import type { RegimenCatalogo, UsoCatalogo } from "@/lib/pacientes/usos";
import { borrarPaciente, cancelarLink, crearLink, guardarPaciente, pedirDatosPorLink, type Estado } from "./acciones";

type Vigencia = { dias: number; texto: string };

export function FormularioPaciente({
  id,
  inicial,
  regimenes,
  usos,
}: {
  id?: string;
  inicial: ValoresFiscales;
  regimenes: RegimenCatalogo[];
  usos: UsoCatalogo[];
}) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(guardarPaciente, {});
  const valores = { ...inicial, ...estado.valores };
  return (
    <form onSubmit={enviarSinReiniciar(accion)} className="space-y-4" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      {estado.ok && <Aviso>Datos guardados.</Aviso>}
      {/* La llave hace que, tras guardar, los campos tomen lo que quedó en la base. */}
      <CamposFiscales
        key={JSON.stringify(valores)}
        modo="profesional"
        valores={valores}
        campos={estado.campos ?? {}}
        regimenes={regimenes}
        usos={usos}
      />
      <div className="flex justify-end">
        <Boton type="submit" disabled={pendiente}>
          {pendiente ? "Guardando…" : id ? "Guardar cambios" : "Guardar paciente"}
        </Boton>
      </div>
    </form>
  );
}

function SelectorVigencia({ vigencias, predeterminada }: { vigencias: readonly Vigencia[]; predeterminada: number }) {
  return (
    <Selector etiqueta="El link vence en" name="vigencia" defaultValue={String(predeterminada)}>
      {vigencias.map((v) => (
        <option key={v.dias} value={v.dias}>
          {v.texto}
        </option>
      ))}
    </Selector>
  );
}

/** Paciente nuevo: solo su nombre y, si se quiere, su celular para mandarle el link por WhatsApp. */
export function FormularioPedirDatos({ vigencias, predeterminada }: { vigencias: readonly Vigencia[]; predeterminada: number }) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(pedirDatosPorLink, {});
  const v = estado.valores ?? {};
  const c = estado.campos ?? {};
  return (
    <form action={accion} className="space-y-4" noValidate>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <Campo etiqueta="Nombre del paciente" name="nombre" defaultValue={v.nombre} error={c.nombre} ayuda="Como lo conoces. Al llenar sus datos se cambia por el de su constancia." required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Celular" name="telefono" type="tel" inputMode="tel" defaultValue={v.telefono} error={c.telefono} ayuda="Opcional. Para abrir WhatsApp con su número." />
        <SelectorVigencia vigencias={vigencias} predeterminada={predeterminada} />
      </div>
      <div className="flex justify-end">
        <Boton type="submit" disabled={pendiente}>
          {pendiente ? "Creando…" : "Crear link"}
        </Boton>
      </div>
    </form>
  );
}

export function FormularioCrearLink({
  pacienteId,
  vigencias,
  predeterminada,
  texto,
}: {
  pacienteId: string;
  vigencias: readonly Vigencia[];
  predeterminada: number;
  texto: string;
}) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(crearLink, {});
  return (
    <form action={accion} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="pacienteId" value={pacienteId} />
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <SelectorVigencia vigencias={vigencias} predeterminada={predeterminada} />
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Creando…" : texto}
      </Boton>
    </form>
  );
}

export function CopiarLink({ url, etiqueta = "Link para el paciente" }: { url: string; etiqueta?: string }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }
  return (
    <div className="flex gap-2">
      <input
        readOnly
        value={url}
        aria-label={etiqueta}
        onFocus={(e) => e.target.select()}
        className="min-w-0 flex-1 rounded-xl border border-linea bg-hueso px-3 py-2.5 text-sm text-gris"
      />
      <Boton type="button" variante="secundario" onClick={copiar}>
        {copiado ? "¡Copiado!" : "Copiar"}
      </Boton>
    </div>
  );
}

export function BotonCancelarLink({ linkId }: { linkId: string }) {
  const [, accion, pendiente] = useActionState<Estado, FormData>(cancelarLink, {});
  return (
    <form
      action={accion}
      onSubmit={(e) => {
        if (!confirm("El paciente ya no podrá abrir este link. ¿Cancelarlo?")) e.preventDefault();
      }}
    >
      <input type="hidden" name="linkId" value={linkId} />
      <Boton type="submit" variante="fantasma" disabled={pendiente}>
        Cancelar link
      </Boton>
    </form>
  );
}

export function BotonBorrarPaciente({ id, nombre }: { id: string; nombre: string }) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(borrarPaciente, {});
  return (
    <form
      action={accion}
      className="space-y-2"
      onSubmit={(e) => {
        if (!confirm(`¿Borrar a ${nombre} de tu directorio?`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      {estado.error && <Aviso tipo="aviso">{estado.error}</Aviso>}
      <Boton type="submit" variante="fantasma" className="text-error hover:bg-error-claro" disabled={pendiente}>
        Borrar paciente
      </Boton>
    </form>
  );
}
