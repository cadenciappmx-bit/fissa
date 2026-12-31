"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Aviso, Boton, Campo, Etiqueta, Tarjeta } from "@/components/ui";
import type { CodigoPostal } from "@/lib/sat/codigos-postales";
import { consultarCodigoPostal, guardarConsultorio, quitarConsultorio, terminarConsultorios, type Estado } from "../acciones";
import { enviarSinReiniciar } from "@/components/enviar";

type Zona = "GENERAL" | "FRONTERIZA_NORTE" | "FRONTERIZA_SUR";
export type ConsultorioVista = {
  id: string;
  nombre: string;
  codigoPostal: string;
  municipio: string | null;
  estadoNombre: string | null;
  zona: Zona;
  avisoFronterizo: boolean;
  acuseEstimulo: string | null;
  serie: string;
  folioSiguiente: number;
};

const NOMBRE_ZONA: Record<Zona, string> = {
  GENERAL: "",
  FRONTERIZA_NORTE: "Región fronteriza norte",
  FRONTERIZA_SUR: "Región fronteriza sur",
};

export function Consultorios({ consultorios, sugerenciaSerie }: { consultorios: ConsultorioVista[]; sugerenciaSerie: string }) {
  const [editando, setEditando] = useState<string | null>(consultorios.length === 0 ? "nuevo" : null);
  const [estadoFin, terminar, terminando] = useActionState<Estado, FormData>(terminarConsultorios, {});
  const [, quitar] = useTransition();

  return (
    <div className="space-y-4">
      <Tarjeta>
        <h2 className="titulo-seccion">¿Dónde atiendes?</h2>
        <p className="mt-1 text-sm text-gris">
          El código postal de cada consultorio va en tus facturas como lugar de expedición. Si atiendes en la frontera, con él
          sabemos si te toca el IVA del 8%.
        </p>
      </Tarjeta>

      {consultorios.map((c) =>
        editando === c.id ? (
          <FormularioConsultorio key={c.id} consultorio={c} alTerminar={() => setEditando(null)} />
        ) : (
          <Tarjeta key={c.id} className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="font-semibold">{c.nombre}</p>
              <p className="text-sm text-gris">
                CP {c.codigoPostal}
                {c.municipio ? ` · ${c.municipio}` : ""}
                {c.estadoNombre ? `, ${c.estadoNombre}` : ""}
              </p>
              <p className="text-sm text-gris">
                Serie {c.serie} · siguiente folio {c.folioSiguiente}
              </p>
              {c.zona !== "GENERAL" && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Etiqueta tono="ambar">{NOMBRE_ZONA[c.zona]}</Etiqueta>
                  <span className="text-sm">
                    {c.avisoFronterizo && c.acuseEstimulo
                      ? "Con aviso y acuse: lo que va al 16% aquí se factura al 8%."
                      : c.avisoFronterizo
                        ? "Falta el folio del acuse del aviso: mientras, aquí se factura al 16%."
                        : "Sin aviso: aquí se factura al 16%."}
                  </span>
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Boton variante="secundario" onClick={() => setEditando(c.id)}>
                Editar
              </Boton>
              <Boton
                variante="fantasma"
                onClick={() => {
                  if (confirm(`¿Quitar «${c.nombre}»?`)) quitar(async () => void (await quitarConsultorio(c.id)));
                }}
              >
                Quitar
              </Boton>
            </div>
          </Tarjeta>
        ),
      )}

      {editando === "nuevo" ? (
        <FormularioConsultorio
          sugerenciaSerie={sugerenciaSerie}
          alTerminar={() => setEditando(null)}
          puedeCancelar={consultorios.length > 0}
        />
      ) : (
        <Boton variante="secundario" onClick={() => setEditando("nuevo")}>
          + Agregar consultorio
        </Boton>
      )}

      {estadoFin.error && <Aviso tipo="error">{estadoFin.error}</Aviso>}
      <form action={terminar} className="flex justify-end">
        <Boton type="submit" disabled={terminando || consultorios.length === 0}>
          {terminando ? "Guardando…" : "Seguir"}
        </Boton>
      </form>
    </div>
  );
}

function FormularioConsultorio({
  consultorio,
  sugerenciaSerie,
  alTerminar,
  puedeCancelar = true,
}: {
  consultorio?: ConsultorioVista;
  sugerenciaSerie?: string;
  alTerminar: () => void;
  puedeCancelar?: boolean;
}) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(guardarConsultorio, {});
  const [cp, setCp] = useState(consultorio?.codigoPostal ?? "");
  // Al editar, se parte de lo que ya se sabe del consultorio guardado.
  const [info, setInfo] = useState<CodigoPostal | null | "no-existe">(
    consultorio
      ? {
          cp: consultorio.codigoPostal,
          estado: "",
          estadoNombre: consultorio.estadoNombre ?? "",
          municipio: null,
          municipioNombre: consultorio.municipio,
          franja: consultorio.zona === "FRONTERIZA_NORTE" ? "NORTE" : consultorio.zona === "FRONTERIZA_SUR" ? "SUR" : null,
        }
      : null,
  );
  const [buscando, buscar] = useTransition();
  const [aviso, setAviso] = useState<"si" | "no" | "">(
    consultorio && consultorio.zona !== "GENERAL" ? (consultorio.avisoFronterizo ? "si" : "no") : "",
  );

  useEffect(() => {
    if (estado.ok) alTerminar();
  }, [estado, alTerminar]);

  function cambiarCp(valor: string) {
    const limpio = valor.replace(/\D/g, "").slice(0, 5);
    setCp(limpio);
    if (limpio.length !== 5) return setInfo(null);
    buscar(async () => setInfo((await consultarCodigoPostal(limpio)) ?? "no-existe"));
  }

  const encontrado = info && info !== "no-existe" ? info : null;
  const nombreFranja = encontrado?.franja === "NORTE" ? "la región fronteriza norte" : "la región fronteriza sur";

  return (
    <Tarjeta>
      <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-4">
        <h3 className="font-semibold">{consultorio ? `Editar ${consultorio.nombre}` : "Nuevo consultorio"}</h3>
        {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
        {consultorio && <input type="hidden" name="id" value={consultorio.id} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombre" name="nombre" defaultValue={estado.valores?.nombre ?? consultorio?.nombre} placeholder="Consultorio Centro" error={estado.campos?.nombre} required />
          <Campo
            etiqueta="Código postal"
            name="codigoPostal"
            inputMode="numeric"
            maxLength={5}
            value={cp}
            onChange={(e) => cambiarCp(e.target.value)}
            error={estado.campos?.codigoPostal ?? (info === "no-existe" ? "Este código postal no está en el catálogo del SAT." : undefined)}
            ayuda={buscando ? "Buscando…" : encontrado ? `${encontrado.municipioNombre ?? "Municipio sin dato"}, ${encontrado.estadoNombre}` : undefined}
            required
          />
        </div>

        {encontrado && !encontrado.municipioNombre && (
          <Campo
            etiqueta="Municipio (opcional)"
            name="municipio"
            defaultValue={estado.valores?.municipio ?? consultorio?.municipio ?? ""}
            ayuda="El SAT no trae el municipio de este código postal. Escríbelo si quieres verlo en tus reportes."
          />
        )}

        {encontrado?.franja && (
          <fieldset className="space-y-2 rounded-xl border border-ambar bg-ambar-claro p-4">
            <legend className="px-1 text-sm font-semibold">Este consultorio está en {nombreFranja}</legend>
            <p className="text-sm">
              ¿Ya presentaste ante el SAT el aviso para aplicar el estímulo fiscal de IVA? Con aviso, lo que va al 16% se factura
              al 8%. Lo exento y lo de tasa 0% no cambian.
            </p>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="radio" name="aviso" value="si" checked={aviso === "si"} onChange={() => setAviso("si")} className="accent-verde" />
                Sí, ya lo presenté
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="aviso" value="no" checked={aviso === "no"} onChange={() => setAviso("no")} className="accent-verde" />
                No, facturo al 16%
              </label>
            </div>
            {estado.campos?.aviso && <p className="text-sm text-error">{estado.campos.aviso}</p>}
            {aviso === "si" && (
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Folio del acuse del aviso</span>
                <input
                  name="acuse"
                  defaultValue={estado.valores?.acuse ?? consultorio?.acuseEstimulo ?? ""}
                  placeholder="Viene en el acuse que te dio el SAT"
                  className="w-full rounded-xl border border-linea bg-white px-3 py-2"
                />
                <span className="mt-1 block text-xs text-gris">Es la evidencia para aplicar el 8%. Sin acuse, se factura al 16%.</span>
                {estado.campos?.acuse && <span className="block text-error">{estado.campos.acuse}</span>}
              </label>
            )}
            <p className="text-xs text-gris">El estímulo se revisa cada año: el decreto de 2026 fue una prórroga.</p>
          </fieldset>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            etiqueta="Serie de tus facturas"
            name="serie"
            defaultValue={estado.valores?.serie ?? consultorio?.serie ?? sugerenciaSerie}
            ayuda="Una letra por consultorio para distinguir sus facturas."
            error={estado.campos?.serie}
            required
          />
          <Campo
            etiqueta="Siguiente folio"
            name="folio"
            type="number"
            min={1}
            defaultValue={estado.valores?.folio ?? consultorio?.folioSiguiente ?? 1}
            ayuda="Si ya facturabas con otra herramienta, sigue tu numeración."
            error={estado.campos?.folio}
            required
          />
        </div>
        <div className="flex justify-end gap-2">
          {puedeCancelar && (
            <Boton type="button" variante="fantasma" onClick={alTerminar}>
              Cancelar
            </Boton>
          )}
          <Boton type="submit" disabled={pendiente || buscando || info === "no-existe"}>
            {pendiente ? "Guardando…" : "Guardar consultorio"}
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}
