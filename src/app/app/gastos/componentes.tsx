"use client";

import { useActionState, useState, useTransition } from "react";
import { useAvisoBreve } from "@/components/sistema/avisos";
import { Icono } from "@/components/sistema/iconos";
import { MenuFila, type AccionFila } from "@/components/sistema/menu-fila";
import { Aviso, Boton } from "@/components/ui";
import { pesos } from "@/lib/dinero";
import { excluirGasto, marcarPagada, quitarGasto, subirGastos, type EstadoAccion, type EstadoSubida } from "./acciones";

/** XML sueltos o el ZIP del SAT. Se leen en el servidor y no se guarda el archivo. */
export function SubirGastos() {
  const [estado, accion, pendiente] = useActionState<EstadoSubida, FormData>(subirGastos, {});
  const [elegidos, setElegidos] = useState<string | null>(null);
  const r = estado.resultados ?? [];
  const sumadas = r.filter((x) => x.resultado === "sumada");
  const repetidas = r.filter((x) => x.resultado === "repetida").length;
  const rechazadas = r.filter((x) => x.resultado === "rechazada");
  return (
    <form action={accion} className="space-y-3">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-tarjeta border-2 border-dashed border-linea bg-hueso/60 px-4 py-6 text-center hover:border-verde has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-menta">
        <span className="grid size-11 place-items-center rounded-control bg-menta text-verde" aria-hidden>
          <Icono nombre="FolderDown" className="size-5" />
        </span>
        <span className="font-semibold text-tinta">{elegidos ?? "Elige tus XML o el ZIP del SAT"}</span>
        <span className="text-sm text-gris">Hasta 300 facturas a la vez. Las repetidas no se cuentan dos veces.</span>
        <input
          type="file"
          name="archivos"
          accept=".xml,.zip,text/xml,application/xml,application/zip"
          multiple
          required
          aria-label="XML de tus gastos o ZIP del SAT"
          className="sr-only"
          onChange={(e) => {
            const n = e.target.files?.length ?? 0;
            setElegidos(n === 0 ? null : n === 1 ? e.target.files![0].name : `${n} archivos elegidos`);
          }}
        />
      </label>
      <Boton type="submit" disabled={pendiente} icono="CirclePlus" className="w-full sm:w-auto">
        {pendiente ? "Sumando tus gastos…" : "Sumar mis gastos"}
      </Boton>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      {r.length > 0 && (
        <div role="status" className="space-y-2 rounded-control bg-menta p-4 text-sm">
          <p className="font-semibold text-tinta">
            {sumadas.length === 0
              ? "No se sumó ninguna factura nueva."
              : `${sumadas.length} ${sumadas.length === 1 ? "factura sumada" : "facturas sumadas"} por ${pesos(sumadas.reduce((s, x) => s + (x.resultado === "sumada" ? x.total : 0), 0))}.`}
            {repetidas > 0 && ` ${repetidas} ya ${repetidas === 1 ? "estaba subida" : "estaban subidas"}.`}
          </p>
          {rechazadas.length > 0 && (
            <ul className="space-y-1 text-[#7a5300]">
              {rechazadas.map((x, i) => (
                <li key={`${x.archivo}-${i}`}>
                  <span className="font-medium">{x.archivo}:</span> {x.resultado === "rechazada" ? x.error : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}

type GastoFila = { id: string; proveedor: string; metodoPago: string | null; pagada: boolean; excluida: boolean; deGasto: boolean };

/** Menú «…» de un gasto: marcarlo pagado, sacarlo de la suma o quitarlo. */
export function AccionesGasto({ g }: { g: GastoFila }) {
  const avisar = useAvisoBreve();
  const [, iniciar] = useTransition();
  const hacer = (accion: () => Promise<EstadoAccion>) =>
    iniciar(async () => {
      const r = await accion();
      avisar(r.error ?? r.ok ?? "");
    });
  const acciones: AccionFila[] = [];
  if (g.metodoPago === "PPD") {
    acciones.push(
      g.pagada
        ? { texto: "Todavía no la pago", icono: "RotateCcw", alHacer: () => hacer(() => marcarPagada(g.id, false)) }
        : { texto: "Ya la pagué", icono: "CircleCheck", alHacer: () => hacer(() => marcarPagada(g.id, true)) },
    );
  }
  acciones.push(
    g.excluida
      ? { texto: "Sí es del consultorio", icono: "CirclePlus", alHacer: () => hacer(() => excluirGasto(g.id, false)) }
      : { texto: "No es del consultorio", icono: "CircleX", alHacer: () => hacer(() => excluirGasto(g.id, true)) },
  );
  if (g.deGasto) {
    acciones.push({
      texto: "Quitar",
      icono: "Trash2",
      peligro: true,
      alHacer: () => {
        if (confirm(`¿Quitar la factura de ${g.proveedor}? Puedes volver a subirla.`)) hacer(() => quitarGasto(g.id));
      },
    });
  }
  return <MenuFila etiqueta={`Acciones del gasto de ${g.proveedor}`} acciones={acciones} />;
}
