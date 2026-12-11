"use client";

import { useState } from "react";
import { Campo, Selector } from "@/components/ui";
import {
  personaPorForma,
  sugerirUso,
  USOS_SENCILLOS,
  type Persona,
  type RegimenCatalogo,
  type UsoCatalogo,
} from "@/lib/pacientes/usos";

export type ValoresFiscales = {
  nombre?: string;
  rfc?: string;
  regimenFiscal?: string;
  codigoPostal?: string;
  usoCfdi?: string;
  email?: string;
  telefono?: string;
};

/**
 * Campos fiscales del paciente. El régimen se filtra por el tipo de RFC y el uso por el régimen,
 * para que no se pueda elegir una combinación que el SAT rechaza.
 * - modo «profesional»: usos de CFDI del catálogo, RFC opcional, celular.
 * - modo «paciente»: «¿para qué usarás la factura?» en palabras sencillas; todo es obligatorio.
 */
export function CamposFiscales({
  modo,
  valores,
  campos,
  regimenes,
  usos,
  regimenesConstancia = [],
}: {
  modo: "profesional" | "paciente";
  valores: ValoresFiscales;
  campos: Record<string, string>;
  regimenes: RegimenCatalogo[];
  usos: UsoCatalogo[];
  regimenesConstancia?: string[];
}) {
  const [rfc, setRfc] = useState(valores.rfc ?? "");
  const [regimen, setRegimen] = useState(valores.regimenFiscal ?? "");
  const [uso, setUso] = useState(valores.usoCfdi ?? "");
  const persona: Persona | null = personaPorForma(rfc);
  const paciente = modo === "paciente";

  const regimenesVisibles = regimenes.filter(
    (r) =>
      (!persona || (persona === "FISICA" ? r.fisica : r.moral)) &&
      (regimenesConstancia.length === 0 || regimenesConstancia.includes(r.clave)),
  );
  const usosVisibles = usos.filter(
    (u) => (!regimen || u.regimenes.includes(regimen)) && (!persona || (persona === "FISICA" ? u.fisica : u.moral)),
  );

  function cambiarRegimen(nuevo: string) {
    setRegimen(nuevo);
    if (uso && !usos.find((u) => u.clave === uso)?.regimenes.includes(nuevo)) setUso(sugerirUso(usos, nuevo, persona));
    if (!uso) setUso(sugerirUso(usos, nuevo, persona));
  }

  function cambiarRfc(nuevo: string) {
    setRfc(nuevo);
    const p = personaPorForma(nuevo);
    const r = regimenes.find((x) => x.clave === regimen);
    if (p && r && !(p === "FISICA" ? r.fisica : r.moral)) setRegimen("");
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etiqueta="RFC"
          name="rfc"
          value={rfc}
          onChange={(e) => cambiarRfc(e.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={13}
          className="[&_input]:uppercase"
          error={campos.rfc}
          ayuda={paciente ? "13 caracteres si eres persona, 12 si es una empresa." : "Opcional. Si lo escribes, se piden los demás datos fiscales."}
          required={paciente}
        />
        <Campo
          etiqueta="Código postal del domicilio fiscal"
          name="codigoPostal"
          inputMode="numeric"
          maxLength={5}
          defaultValue={valores.codigoPostal}
          error={campos.codigoPostal}
          ayuda="El de la constancia, no necesariamente el de donde vive."
          required={paciente}
        />
      </div>
      <Campo
        etiqueta={persona === "MORAL" ? "Razón social" : paciente ? "Nombre completo" : "Nombre"}
        name="nombre"
        defaultValue={valores.nombre}
        error={campos.nombre}
        ayuda={
          persona === "MORAL"
            ? "Tal como en la constancia y sin «S.A. de C.V.»."
            : "Tal como aparece en la constancia de situación fiscal."
        }
        required
      />

      {regimenesConstancia.length > 1 && (
        <p className="text-sm text-gris">Tu constancia tiene varios regímenes: elige el de la actividad con la que pagas.</p>
      )}
      <Selector
        etiqueta="Régimen fiscal"
        name="regimenFiscal"
        value={regimen}
        onChange={(e) => cambiarRegimen(e.target.value)}
        error={campos.regimenFiscal}
        required={paciente}
      >
        <option value="">{paciente ? "Elige el de tu constancia" : "Sin régimen"}</option>
        {regimenesVisibles.map((r) => (
          <option key={r.clave} value={r.clave}>
            {r.descripcion} ({r.clave})
          </option>
        ))}
      </Selector>

      {paciente ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">¿Para qué usarás la factura?</legend>
          <div className="grid gap-2">
            {USOS_SENCILLOS.filter((s) => usosVisibles.some((u) => u.clave === s.clave)).map((s) => (
              <label
                key={s.clave}
                className="flex cursor-pointer gap-3 rounded-xl border border-linea p-3 has-[:checked]:border-verde has-[:checked]:bg-menta"
              >
                <input
                  type="radio"
                  name="usoCfdi"
                  value={s.clave}
                  checked={uso === s.clave}
                  onChange={() => setUso(s.clave)}
                  className="mt-1 accent-verde"
                />
                <span>
                  <span className="block text-sm font-semibold">{s.texto}</span>
                  <span className="block text-sm text-gris">{s.ayuda}</span>
                </span>
              </label>
            ))}
          </div>
          {regimen === "626" && persona === "FISICA" && (
            <p className="mt-2 text-sm text-gris">
              En el RESICO no se aplican deducciones personales. Si también tienes sueldo, pide la factura con ese régimen
              para deducirla en tu anual.
            </p>
          )}
          {campos.usoCfdi && <p className="mt-1 text-sm text-error">{campos.usoCfdi}</p>}
        </fieldset>
      ) : (
        <Selector
          etiqueta="Uso de la factura (uso de CFDI)"
          name="usoCfdi"
          value={uso}
          onChange={(e) => setUso(e.target.value)}
          error={campos.usoCfdi}
        >
          <option value="">Sin uso</option>
          {usosVisibles.map((u) => (
            <option key={u.clave} value={u.clave}>
              {u.clave} · {u.descripcion.replace(/\.$/, "")}
            </option>
          ))}
        </Selector>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etiqueta={paciente ? "Correo para mandarte la factura" : "Correo"}
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={valores.email}
          error={campos.email}
          ayuda="Opcional."
        />
        {!paciente && (
          <Campo
            etiqueta="Celular"
            name="telefono"
            type="tel"
            inputMode="tel"
            defaultValue={valores.telefono}
            error={campos.telefono}
            ayuda="Opcional. Para mandarle cosas por WhatsApp."
          />
        )}
      </div>
    </div>
  );
}
