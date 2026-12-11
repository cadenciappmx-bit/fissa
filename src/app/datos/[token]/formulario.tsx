"use client";

import { useActionState, useState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { CamposFiscales } from "@/components/campos-fiscales";
import { Aviso, Boton, BotonA, Tarjeta } from "@/components/ui";
import type { RegimenCatalogo, UsoCatalogo } from "@/lib/pacientes/usos";
import type { EstadoConfirmacion, EstadoLectura } from "./acciones";

type Accion<E> = (estado: E, form: FormData) => Promise<E>;

export function FormularioDelPaciente({
  leer,
  confirmar,
  profesional,
  regimenes,
  usos,
}: {
  leer: Accion<EstadoLectura>;
  confirmar: Accion<EstadoConfirmacion>;
  profesional: string;
  regimenes: RegimenCatalogo[];
  usos: UsoCatalogo[];
}) {
  const [lectura, accionLeer, leyendo] = useActionState(leer, {});
  const [confirmacion, accionConfirmar, confirmando] = useActionState(confirmar, {});
  const [aMano, setAMano] = useState(false);
  const [archivo, setArchivo] = useState<string | null>(null);

  if (confirmacion.ok) {
    return (
      <Tarjeta className="space-y-2 text-center">
        <p className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-menta text-2xl text-verde" aria-hidden>
          ✓
        </p>
        <h2 className="text-xl font-semibold">¡Listo, gracias!</h2>
        {confirmacion.descargas?.length ? (
          <>
            <p className="text-gris">
              {confirmacion.descargas.length === 1 ? "Tu factura ya está hecha." : "Tus facturas ya están hechas."} Descarga los dos
              archivos y guárdalos: el XML es el que vale ante el SAT.
            </p>
            {confirmacion.descargas.map((d) => (
              <div key={d.url} className="space-y-2 pt-2">
                {confirmacion.descargas!.length > 1 && <p className="font-semibold">Factura {d.folio}</p>}
                <div className="grid gap-2 sm:grid-cols-2">
                  <BotonA href={`${d.url}/pdf`} download>
                    Descargar PDF
                  </BotonA>
                  <BotonA href={`${d.url}/xml`} download variante="secundario">
                    Descargar XML
                  </BotonA>
                </div>
              </div>
            ))}
            <p className="pt-2 text-sm text-gris">
              Si después la necesitas, pídesela a {profesional}. Factura hecha con{" "}
              <span className="font-marca font-semibold text-tinta">
                fi<span className="text-verde">ss</span>a
              </span>
              .
            </p>
          </>
        ) : (
          <p className="text-gris">
            {confirmacion.facturasTimbradas
              ? `Tu factura ya está hecha. ${profesional} te la hará llegar.`
              : `${profesional} ya tiene tus datos para hacer tu factura.`}{" "}
            Ya puedes cerrar esta página.
          </p>
        )}
      </Tarjeta>
    );
  }

  const leida = Boolean(lectura.valores);
  const mostrarFormulario = aMano || leida || Boolean(lectura.error) || Boolean(confirmacion.campos || confirmacion.error);
  const valores = confirmacion.valores ?? lectura.valores ?? {};

  return (
    <div className="space-y-5">
      <Tarjeta className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Sube tu constancia de situación fiscal</h2>
          <p className="text-sm text-gris">
            Es el PDF que descargas del SAT. Leemos tus datos de ahí para que no tengas que escribirlos.
          </p>
        </div>
        <form action={accionLeer} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-linea px-3 py-2 hover:border-verde has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-menta">
            <span className="shrink-0 rounded-lg bg-menta px-3 py-1.5 text-sm font-semibold text-verde">Elegir PDF</span>
            <span className="truncate text-sm text-gris">{archivo ?? "Ningún archivo elegido"}</span>
            <input
              type="file"
              name="constancia"
              accept="application/pdf,.pdf"
              aria-label="Constancia de situación fiscal (PDF)"
              className="sr-only"
              onChange={(e) => setArchivo(e.target.files?.[0]?.name ?? null)}
            />
          </label>
          <Boton type="submit" variante="secundario" disabled={leyendo}>
            {leyendo ? "Leyendo…" : "Leer mi constancia"}
          </Boton>
        </form>
        {lectura.error && <Aviso tipo="aviso">{lectura.error}</Aviso>}
        {!mostrarFormulario && (
          <button type="button" onClick={() => setAMano(true)} className="text-sm font-semibold text-verde hover:underline">
            No la tengo: prefiero escribir mis datos
          </button>
        )}
      </Tarjeta>

      {mostrarFormulario && (
        <form onSubmit={enviarSinReiniciar(accionConfirmar)} className="space-y-4" noValidate>
          <input type="hidden" name="origen" value={leida ? "constancia" : "a-mano"} />
          <Tarjeta className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">{leida ? "Revisa tus datos" : "Escribe tus datos"}</h2>
              <p className="text-sm text-gris">
                {leida
                  ? "Los leímos de tu constancia. Confirma que estén bien: el SAT revisa que coincidan."
                  : "Cópialos de tu constancia de situación fiscal: el SAT revisa que coincidan."}
              </p>
            </div>
            {lectura.avisos?.map((a) => (
              <Aviso key={a} tipo="aviso">
                {a}
              </Aviso>
            ))}
            {confirmacion.error && <Aviso tipo="error">{confirmacion.error}</Aviso>}
            <CamposFiscales
              key={`${lectura.leido ?? 0}-${JSON.stringify(confirmacion.valores ?? {})}`}
              modo="paciente"
              valores={valores}
              campos={confirmacion.campos ?? {}}
              regimenes={regimenes}
              usos={usos}
              regimenesConstancia={lectura.regimenes ?? []}
            />
          </Tarjeta>
          <Boton type="submit" className="w-full" disabled={confirmando}>
            {confirmando ? "Enviando…" : "Confirmar mis datos"}
          </Boton>
        </form>
      )}
    </div>
  );
}
