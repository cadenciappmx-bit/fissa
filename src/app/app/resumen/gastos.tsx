"use client";

import { useActionState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { Aviso, Boton, Campo } from "@/components/ui";
import { guardarGastos, type EstadoGastos } from "./acciones";

export function FormularioGastos({ mes, subtotal, iva, puedeEditar }: { mes: string; subtotal: number; iva: number; puedeEditar: boolean }) {
  const [estado, accion, pendiente] = useActionState<EstadoGastos, FormData>(guardarGastos, {});
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-3">
      <input type="hidden" name="mes" value={mes} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo
          etiqueta="Otros gastos con factura, sin IVA"
          name="subtotal"
          inputMode="decimal"
          defaultValue={subtotal ? subtotal.toFixed(2) : ""}
          placeholder="0.00"
          ayuda="Renta, luz, internet, material…"
          disabled={!puedeEditar}
        />
        <Campo etiqueta="IVA de esos gastos" name="iva" inputMode="decimal" defaultValue={iva ? iva.toFixed(2) : ""} placeholder="0.00" ayuda="Viene en cada factura." disabled={!puedeEditar} />
      </div>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      {estado.ok && <p className="text-sm text-verde">{estado.ok}</p>}
      {puedeEditar && (
        <Boton type="submit" variante="secundario" disabled={pendiente}>
          {pendiente ? "Guardando…" : "Guardar gastos"}
        </Boton>
      )}
    </form>
  );
}
