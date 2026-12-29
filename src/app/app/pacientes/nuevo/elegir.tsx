"use client";

import { useState } from "react";
import type { RegimenCatalogo, UsoCatalogo } from "@/lib/pacientes/usos";
import { FormularioPaciente, FormularioPedirDatos } from "../formularios";

const OPCIONES = [
  { clave: "link", titulo: "Mandarle un link", texto: "Sube su constancia o escribe sus datos desde su celular. Lo más rápido si no los tienes a la mano." },
  { clave: "captura", titulo: "Capturar yo sus datos", texto: "Si te mandó su constancia o ya tienes su RFC, régimen y código postal." },
] as const;

export function FormularioPacienteNuevo({
  regimenes,
  usos,
  vigencias,
  predeterminada,
  modoInicial = "link",
}: {
  regimenes: RegimenCatalogo[];
  usos: UsoCatalogo[];
  vigencias: readonly { dias: number; texto: string }[];
  predeterminada: number;
  modoInicial?: "link" | "captura";
}) {
  const [modo, setModo] = useState<"link" | "captura">(modoInicial);
  return (
    <div className="space-y-5">
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">¿Cómo quieres agregarlo?</legend>
        {OPCIONES.map((o) => (
          <label
            key={o.clave}
            className="flex cursor-pointer gap-3 rounded-xl border border-linea p-4 has-[:checked]:border-verde has-[:checked]:bg-menta"
          >
            <input type="radio" name="modo" checked={modo === o.clave} onChange={() => setModo(o.clave)} className="mt-1 accent-verde" />
            <span>
              <span className="block text-sm font-semibold">{o.titulo}</span>
              <span className="block text-sm text-gris">{o.texto}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {modo === "link" ? (
        <FormularioPedirDatos vigencias={vigencias} predeterminada={predeterminada} />
      ) : (
        <FormularioPaciente inicial={{}} regimenes={regimenes} usos={usos} />
      )}
    </div>
  );
}
