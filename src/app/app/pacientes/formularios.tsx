"use client";

import { useActionState, useState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { CamposFiscales, type ValoresFiscales } from "@/components/campos-fiscales";
import { Icono } from "@/components/sistema/iconos";
import { Aviso, Boton, Campo, Selector } from "@/components/ui";
import type { LecturaConstancia } from "@/lib/pacientes/lectura-constancia";
import type { RegimenCatalogo, UsoCatalogo } from "@/lib/pacientes/usos";
import { borrarPaciente, cancelarLink, crearLink, guardarPaciente, leerConstanciaEnPanel, pedirDatosPorLink, type Estado } from "./acciones";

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
  const [estado, accion, pendiente] = useActionState<Estado & { orden?: number }, FormData>(
    async (previo, form) => ({ ...(await guardarPaciente(previo, form)), orden: Date.now() }),
    {},
  );
  // Las dos marcas de tiempo se toman en el navegador para poder comparar cuál fue lo último.
  const [lectura, accionLeer, leyendo] = useActionState<LecturaConstancia, FormData>(
    async (previo, form) => ({ ...(await leerConstanciaEnPanel(previo, form)), leido: Date.now() }),
    {},
  );
  const leida = Boolean(lectura.valores);
  // Lo último que pasó manda: si se acaba de leer la constancia, sus datos (los que trae) reemplazan a los fiscales.
  const lecturaReciente = leida && (lectura.leido ?? 0) > (estado.orden ?? 0);
  const valores = lecturaReciente ? { ...inicial, ...estado.valores, ...sinVacios(lectura.valores!) } : { ...inicial, ...estado.valores };
  return (
    <div className="space-y-4">
      <LectorConstancia accion={accionLeer} leyendo={leyendo} lectura={lectura} />
      <form onSubmit={enviarSinReiniciar(accion)} className="space-y-4" noValidate>
        {id && <input type="hidden" name="id" value={id} />}
        <input type="hidden" name="origen" value={leida ? "constancia" : "a-mano"} />
        {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
        {estado.ok && <Aviso>Datos guardados.</Aviso>}
        {lecturaReciente &&
          lectura.avisos?.map((a) => (
            <Aviso key={a} tipo="aviso">
              {a}
            </Aviso>
          ))}
        {/* La llave hace que, tras guardar o leer la constancia, los campos tomen los valores nuevos. */}
        <CamposFiscales
          key={`${lectura.leido ?? 0}-${JSON.stringify(valores)}`}
          modo="profesional"
          valores={valores}
          campos={estado.campos ?? {}}
          regimenes={regimenes}
          usos={usos}
          regimenesConstancia={leida ? (lectura.regimenes ?? []) : []}
        />
        <div className="flex justify-end">
          <Boton type="submit" disabled={pendiente}>
            {pendiente ? "Guardando…" : id ? "Guardar cambios" : "Guardar paciente"}
          </Boton>
        </div>
      </form>
    </div>
  );
}

function sinVacios(v: ValoresFiscales): ValoresFiscales {
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x)) as ValoresFiscales;
}

/** El paciente te mandó su constancia por WhatsApp o correo: al elegir el PDF se lee y se llenan sus datos. No se guarda. */
function LectorConstancia({ accion, leyendo, lectura }: { accion: (form: FormData) => void; leyendo: boolean; lectura: LecturaConstancia }) {
  const [archivo, setArchivo] = useState<string | null>(null);
  return (
    <form action={accion} className="space-y-3 rounded-tarjeta border border-dashed border-linea bg-hueso/60 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-menta text-verde" aria-hidden>
          <Icono nombre="FileText" className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-tinta">¿Te mandó su constancia de situación fiscal?</p>
          <p className="text-sm text-gris">
            {leyendo
              ? "Leyendo sus datos…"
              : seLeyo(lectura)
                ? `Leímos ${archivo ?? "su constancia"}. Revisa los datos abajo y guarda.`
                : "Sube el PDF y llenamos sus datos. No guardamos el archivo."}
          </p>
        </div>
        <label className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-control border border-linea bg-white px-4 text-sm font-semibold text-tinta shadow-tarjeta hover:border-verde/50 hover:text-verde has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-menta has-[:disabled]:opacity-60">
          <Icono nombre="FolderDown" className="size-[18px]" />
          {seLeyo(lectura) ? "Subir otra" : "Subir constancia"}
          <input
            type="file"
            name="constancia"
            accept="application/pdf,.pdf"
            aria-label="Constancia de situación fiscal del paciente (PDF)"
            className="sr-only"
            disabled={leyendo}
            onChange={(e) => {
              const elegido = e.target.files?.[0];
              if (!elegido) return;
              setArchivo(elegido.name);
              e.target.form?.requestSubmit();
            }}
          />
        </label>
      </div>
      {lectura.error && <Aviso tipo="aviso">{lectura.error}</Aviso>}
    </form>
  );
}

const seLeyo = (l: LecturaConstancia) => Boolean(l.valores) && !l.error;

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
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-4" noValidate>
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
