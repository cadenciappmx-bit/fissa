"use client";

import { useActionState } from "react";
import { Aviso, Boton, Campo, Tarjeta } from "@/components/ui";
import { guardarDatosFiscales, type Estado } from "../acciones";
import { enviarSinReiniciar } from "@/components/enviar";

const REGIMENES = [
  {
    clave: "612",
    titulo: "Actividades empresariales y profesionales (612)",
    texto: "El régimen de siempre para honorarios. Puedes deducir tus gastos del consultorio.",
  },
  {
    clave: "626",
    titulo: "Régimen Simplificado de Confianza, RESICO (626)",
    texto: "Pagas un porcentaje bajo sobre lo que cobras, sin deducir gastos. Tiene tope de ingresos al año.",
  },
];

export function FormularioFiscal({
  inicial,
  sellos,
}: {
  inicial: { rfc: string; razonSocial: string; regimenFiscal: string; cpFiscal: string };
  sellos: { noCertificado: string; vence: string; diasParaVencer: number } | null;
}) {
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(guardarDatosFiscales, {});
  const v = { ...inicial, ...estado.valores };
  const c = estado.campos ?? {};
  const vence = sellos ? new Date(sellos.vence) : null;
  const diasParaVencer = sellos?.diasParaVencer ?? null;

  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-4">
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <Tarjeta className="space-y-4">
        <div>
          <h2 className="titulo-seccion">Tus datos fiscales</h2>
          <p className="text-sm text-gris">Cópialos de tu constancia de situación fiscal: el SAT revisa que coincidan.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            etiqueta="RFC"
            name="rfc"
            defaultValue={v.rfc}
            autoCapitalize="characters"
            maxLength={13}
            className="[&_input]:uppercase"
            error={c.rfc}
            required
          />
          <Campo
            etiqueta="Código postal de tu domicilio fiscal"
            name="cpFiscal"
            inputMode="numeric"
            maxLength={5}
            defaultValue={v.cpFiscal}
            error={c.cpFiscal}
            required
          />
        </div>
        <Campo
          etiqueta="Nombre"
          name="razonSocial"
          defaultValue={v.razonSocial}
          ayuda="Tal como aparece en tu constancia, por ejemplo ANA MARÍA LÓPEZ PÉREZ."
          error={c.razonSocial}
          required
        />
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Régimen fiscal</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {REGIMENES.map((r) => (
              <label key={r.clave} className="flex cursor-pointer gap-3 rounded-xl border border-linea p-4 has-[:checked]:border-verde has-[:checked]:bg-menta">
                <input type="radio" name="regimenFiscal" value={r.clave} defaultChecked={v.regimenFiscal === r.clave} className="mt-1 accent-verde" />
                <span>
                  <span className="block text-sm font-semibold">{r.titulo}</span>
                  <span className="block text-sm text-gris">{r.texto}</span>
                </span>
              </label>
            ))}
          </div>
          {c.regimenFiscal && <p className="mt-1 text-sm text-error">{c.regimenFiscal}</p>}
          <p className="mt-2 text-xs text-gris">¿No sabes cuál es el tuyo? Viene en tu constancia, en «Regímenes».</p>
        </fieldset>
      </Tarjeta>

      <Tarjeta className="space-y-4">
        <div>
          <h2 className="titulo-seccion">Tu sello digital (CSD)</h2>
          <p className="text-sm text-gris">
            Con él se firman tus facturas. No es tu e.firma: el sello digital se tramita en el portal del SAT y trae un archivo
            .cer, un .key y una contraseña.
          </p>
        </div>
        {sellos && vence && (
          <Aviso tipo={diasParaVencer !== null && diasParaVencer < 30 ? "aviso" : "info"}>
            Sello vigente hasta el {vence.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })} (certificado{" "}
            {sellos.noCertificado}). Sube otro solo si lo renovaste.
          </Aviso>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Certificado (.cer)" name="cer" type="file" accept=".cer" error={c.cer} />
          <Campo etiqueta="Llave privada (.key)" name="key" type="file" accept=".key" error={c.key} />
        </div>
        <Campo
          etiqueta="Contraseña de la llave privada"
          name="contrasena"
          type="password"
          autoComplete="off"
          error={c.contrasena}
          className="sm:max-w-sm"
        />
        {estado.error || Object.keys(c).length ? (
          <p className="text-sm text-gris">Por seguridad, vuelve a elegir tus archivos y tu contraseña.</p>
        ) : null}
        <p className="flex items-start gap-2 rounded-xl bg-hueso p-3 text-sm text-gris">
          <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 fill-verde" aria-hidden>
            <path d="M10 1a5 5 0 0 0-5 5v3H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1V6a5 5 0 0 0-5-5Zm-3 8V6a3 3 0 0 1 6 0v3H7Z" />
          </svg>
          Tus sellos van directo al servicio de timbrado. fissa revisa que estén vigentes y sean tuyos, pero no guarda tu llave
          ni tu contraseña.
        </p>
      </Tarjeta>

      <div className="flex justify-end">
        <Boton type="submit" disabled={pendiente}>
          {pendiente ? "Revisando tus sellos…" : "Guardar y terminar"}
        </Boton>
      </div>
    </form>
  );
}
