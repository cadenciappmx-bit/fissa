"use client";

import { useActionState, useMemo, useState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { Aviso, Boton } from "@/components/ui";
import { pesos } from "@/lib/dinero";
import { calcularFactura, FORMAS_DE_PAGO, r2, type EntradaMotor, type FormaDePago, type RenglonEntrada } from "@/lib/fiscal/motor";
import { registrarVentas, type EstadoCaptura } from "./acciones";
import { MAXIMO_VENTAS } from "./limites";

/** Un concepto listo para venderse al público: el renglón ya decidido por el catálogo. */
export type ConceptoVenta = Omit<RenglonEntrada, "precio"> & { id: string; nombre: string; precio: number | null };
type ConsultorioVenta = EntradaMotor["consultorio"] & { id: string; nombre: string };

type Fila = { clave: number; dia: string; conceptoId: string; cantidad: string; precio: string; forma: FormaDePago };

const FORMAS = FORMAS_DE_PAGO.filter((f) => f.clave !== "pendiente") as { clave: FormaDePago; texto: string }[];
const campo =
  "w-full rounded-lg border border-linea bg-white px-2.5 py-2 text-base outline-none focus:border-verde focus:ring-2 focus:ring-menta aria-[invalid=true]:border-error";

function numero(texto: string): number {
  const n = Number(texto.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export function CapturaVentas({
  emisor,
  consultorios,
  conceptos,
  desde,
  hasta,
  periodo,
}: {
  emisor: Omit<EntradaMotor["emisor"], "sellosVencen"> & { sellosVencen: string | null };
  consultorios: ConsultorioVenta[];
  conceptos: ConceptoVenta[];
  desde: string;
  hasta: string;
  periodo: string;
}) {
  const [estado, accion, enviando] = useActionState<EstadoCaptura, FormData>(registrarVentas, {});
  const [consultorioId, setConsultorioId] = useState(consultorios[0]?.id ?? "");
  const porId = useMemo(() => new Map(conceptos.map((c) => [c.id, c])), [conceptos]);
  const nueva = (clave: number, base?: Fila): Fila => {
    const c = porId.get(base?.conceptoId ?? "") ?? conceptos[0];
    return {
      clave,
      dia: base?.dia ?? hasta,
      conceptoId: c?.id ?? "",
      cantidad: "1",
      precio: c?.precio != null ? String(c.precio) : "",
      forma: base?.forma ?? "01",
    };
  };
  const [filas, setFilas] = useState<Fila[]>(() => [nueva(0)]);
  const [siguiente, setSiguiente] = useState(1);
  const consultorio = consultorios.find((c) => c.id === consultorioId) ?? consultorios[0];

  const cambiar = (clave: number, cambio: Partial<Fila>) =>
    setFilas((fs) =>
      fs.map((f) => {
        if (f.clave !== clave) return f;
        const otra = { ...f, ...cambio };
        // Al cambiar de concepto se pone su precio de lista.
        if (cambio.conceptoId && cambio.conceptoId !== f.conceptoId) {
          const c = porId.get(cambio.conceptoId);
          otra.precio = c?.precio != null ? String(c.precio) : "";
        }
        return otra;
      }),
    );
  const agregar = () => {
    if (filas.length >= MAXIMO_VENTAS) return;
    // La nueva repite fecha, concepto y forma de pago de la última: suele ser lo mismo.
    setFilas((fs) => [...fs, nueva(siguiente, fs.at(-1))]);
    setSiguiente((n) => n + 1);
  };
  const quitar = (clave: number) => setFilas((fs) => (fs.length > 1 ? fs.filter((f) => f.clave !== clave) : fs));

  // Cada venta pasa por el mismo cálculo que Facturar (sin paciente: público en general).
  const calculadas = filas.map((f) => {
    const c = porId.get(f.conceptoId);
    if (!c || !consultorio) return { total: 0, error: "Elige un concepto." };
    const r = calcularFactura({
      emisor: { ...emisor, sellosVencen: emisor.sellosVencen ? new Date(emisor.sellosVencen) : null },
      consultorio,
      receptor: null,
      renglones: [{ ...c, cantidad: numero(f.cantidad), precio: f.precio.trim() ? numero(f.precio) : NaN }],
      pago: { forma: f.forma, pendiente: false },
      usoCfdi: null,
      usos: [],
      ahora: new Date(),
    });
    const bloqueo = r.avisos.find((a) => a.nivel === "bloqueo");
    const fueraDeFecha = !f.dia || f.dia < desde || f.dia > hasta;
    return {
      total: r.total,
      error: fueraDeFecha ? `La fecha tiene que ser de ${periodo} y no después de hoy.` : (bloqueo?.texto ?? null),
    };
  });
  const total = r2(calculadas.reduce((s, c) => s + c.total, 0));
  const conError = calculadas.findIndex((c) => c.error);
  const datos = JSON.stringify({
    consultorioId,
    ventas: filas.map((f) => ({ dia: f.dia, conceptoId: f.conceptoId, cantidad: numero(f.cantidad), precio: numero(f.precio), forma: f.forma })),
  });

  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-4">
      <input type="hidden" name="datos" value={datos} />
      {consultorios.length > 1 && (
        <label className="block max-w-sm">
          <span className="mb-1 block text-sm font-medium">Consultorio</span>
          <select value={consultorioId} onChange={(e) => setConsultorioId(e.target.value)} className={campo}>
            {consultorios.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="rounded-2xl border border-linea bg-white">
        <div
          aria-hidden
          className="hidden gap-2 border-b border-linea px-4 py-2 text-xs font-semibold uppercase tracking-wide text-gris md:grid md:grid-cols-[9.25rem_minmax(0,1fr)_4rem_6rem_9.5rem_6rem_2rem]"
        >
          <span>Fecha</span>
          <span>Concepto</span>
          <span>Cantidad</span>
          <span>Precio</span>
          <span>Cómo te pagó</span>
          <span className="text-right">Total</span>
          <span />
        </div>
        <ol className="divide-y divide-linea">
          {filas.map((f, i) => {
            const n = i + 1;
            const error = calculadas[i].error;
            return (
              <li
                key={f.clave}
                aria-label={`Venta ${n}`}
                className="grid grid-cols-2 gap-2 px-4 py-3 md:grid-cols-[9.25rem_minmax(0,1fr)_4rem_6rem_9.5rem_6rem_2rem] md:items-start"
              >
                <label className="col-span-2 md:col-span-1">
                  <span className="mb-1 block text-xs font-medium text-gris md:sr-only">Fecha de la venta {n}</span>
                  <input
                    type="date"
                    value={f.dia}
                    min={desde}
                    max={hasta}
                    onChange={(e) => cambiar(f.clave, { dia: e.target.value })}
                    className={campo}
                    aria-label={`Fecha de la venta ${n}`}
                  />
                </label>
                <label className="col-span-2 md:col-span-1">
                  <span className="mb-1 block text-xs font-medium text-gris md:sr-only">Concepto de la venta {n}</span>
                  <select
                    value={f.conceptoId}
                    onChange={(e) => cambiar(f.clave, { conceptoId: e.target.value })}
                    className={campo}
                    aria-label={`Concepto de la venta ${n}`}
                  >
                    {conceptos.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="mb-1 block text-xs font-medium text-gris md:sr-only">Cantidad de la venta {n}</span>
                  <input
                    inputMode="decimal"
                    value={f.cantidad}
                    onChange={(e) => cambiar(f.clave, { cantidad: e.target.value })}
                    className={campo}
                    aria-label={`Cantidad de la venta ${n}`}
                  />
                </label>
                <label>
                  <span className="mb-1 block text-xs font-medium text-gris md:sr-only">Precio de la venta {n}</span>
                  <input
                    inputMode="decimal"
                    value={f.precio}
                    placeholder="$0.00"
                    onChange={(e) => cambiar(f.clave, { precio: e.target.value })}
                    className={campo}
                    aria-label={`Precio de la venta ${n}`}
                  />
                </label>
                <label className="col-span-2 md:col-span-1">
                  <span className="mb-1 block text-xs font-medium text-gris md:sr-only">Cómo te pagó la venta {n}</span>
                  <select
                    value={f.forma}
                    onChange={(e) => cambiar(f.clave, { forma: e.target.value as FormaDePago })}
                    className={campo}
                    aria-label={`Cómo te pagó la venta ${n}`}
                  >
                    {FORMAS.map((x) => (
                      <option key={x.clave} value={x.clave}>
                        {x.texto}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="flex items-center font-semibold md:justify-end md:py-2">{pesos(calculadas[i].total)}</p>
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => quitar(f.clave)}
                    disabled={filas.length === 1}
                    aria-label={`Quitar la venta ${n}`}
                    className="rounded-lg px-2 py-2 text-gris hover:bg-hueso hover:text-error disabled:invisible"
                  >
                    ✕
                  </button>
                </div>
                {error && <p className="col-span-2 text-sm text-error md:col-span-7">{error}</p>}
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linea px-4 py-3">
          <Boton type="button" variante="fantasma" onClick={agregar} disabled={filas.length >= MAXIMO_VENTAS}>
            + Agregar otra venta
          </Boton>
          <p className="text-sm text-gris">
            {filas.length === 1 ? "1 venta" : `${filas.length} ventas`} · <strong className="text-base text-tinta">{pesos(total)}</strong>
          </p>
        </div>
      </div>

      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <div className="flex flex-wrap items-center gap-3">
        <Boton type="submit" disabled={enviando || conError !== -1}>
          {enviando ? "Registrando…" : filas.length === 1 ? "Registrar 1 venta" : `Registrar ${filas.length} ventas`}
        </Boton>
        {conError !== -1 && <span className="text-sm text-gris">Revisa la venta {conError + 1} para poder registrar.</span>}
      </div>
    </form>
  );
}
