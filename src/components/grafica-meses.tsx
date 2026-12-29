import type { ReactNode } from "react";
import { pesos } from "@/lib/dinero";

// Columnas de lo facturado por mes. Una sola serie, sin leyenda: los meses anteriores en menta y el actual en
// verde con su cifra encima. Cada columna muestra su globo al pasar el mouse o con el teclado, y la tabla tiene
// todos los valores. Un mes sin facturas se ve vacío: nunca se rellena.

export type DatoMes = { clave: string; corto: string; largo: string; valor: number; facturas: number };

/** Techo del eje con tres tramos redondos ($400, $800, $1,200…). */
export function techoDelEje(maximo: number): number {
  if (maximo <= 0) return 1200;
  const tramo = maximo / 3;
  const potencia = 10 ** Math.floor(Math.log10(tramo));
  for (const paso of [1, 2, 2.5, 5, 10]) if (paso * potencia >= tramo) return paso * potencia * 3;
  return 30 * potencia;
}

function compacto(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toLocaleString("es-MX", { maximumFractionDigits: 1 })} M`;
  if (n >= 100_000) return `$${(n / 1000).toLocaleString("es-MX", { maximumFractionDigits: 0 })} mil`;
  return `$${n.toLocaleString("es-MX", { maximumFractionDigits: 0 })}`;
}

export function GraficaMeses({ datos, titulo, accion }: { datos: DatoMes[]; titulo: string; accion?: ReactNode }) {
  const techo = techoDelEje(Math.max(...datos.map((d) => d.valor)));
  const marcas = [techo, (techo * 2) / 3, techo / 3, 0];
  const actual = datos[datos.length - 1];
  const sinHistorial = datos.every((d) => d.valor === 0);

  return (
    <figure className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <figcaption className="font-marca text-lg font-semibold tracking-[-0.035em]">
          Facturación<span className="sr-only">: {titulo}</span>
        </figcaption>
        {accion}
      </div>
      <div className="relative flex gap-3 pt-8" aria-hidden="true">
        <div className="relative h-48 w-12 shrink-0 text-right text-xs text-gris sm:h-52">
          {marcas.map((m, i) => (
            <span key={m} className="cifra absolute right-0 -translate-y-1/2" style={{ top: `${(i / 3) * 100}%` }}>
              {compacto(m)}
            </span>
          ))}
        </div>
        <div className="relative h-48 flex-1 sm:h-52">
          {marcas.map((m, i) => (
            <div key={m} className={`absolute inset-x-0 border-t ${i === 3 ? "border-linea" : "border-dashed border-linea-suave"}`} style={{ top: `${(i / 3) * 100}%` }} />
          ))}
          {sinHistorial && (
            <p className="absolute inset-x-0 top-1/3 text-center text-sm text-gris">Aún no hay facturas timbradas en estos meses.</p>
          )}
          <div className="absolute inset-0 flex items-end gap-2 sm:gap-4">
            {datos.map((d, i) => {
              const alto = Math.max((d.valor / techo) * 100, 0);
              const esActual = d === actual;
              return (
                <div
                  key={d.clave}
                  tabIndex={0}
                  className="group relative flex h-full flex-1 items-end justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-verde/40"
                  aria-label={`${d.largo}: ${pesos(d.valor)}, ${d.facturas} ${d.facturas === 1 ? "factura" : "facturas"}`}
                >
                  <div
                    className={`relative w-full max-w-14 rounded-t-[10px] rounded-b-[3px] ${esActual ? "bg-verde" : "bg-[#a6dcc8] group-hover:bg-[#8fd2ba]"} ${d.valor > 0 ? "" : "!rounded-[2px] bg-[#cfe9df]"}`}
                    style={{ height: d.valor > 0 ? `${alto}%` : "3px" }}
                  >
                    {esActual && d.valor > 0 && (
                      <span className="cifra absolute bottom-full left-1/2 mb-2 -translate-x-1/2 rounded-full bg-[#153f34] px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-white">
                        {pesos(d.valor)}
                      </span>
                    )}
                  </div>
                  <div
                    role="tooltip"
                    className={`pointer-events-none absolute bottom-full z-10 mb-10 hidden rounded-xl border border-linea bg-white px-3 py-2 text-xs whitespace-nowrap shadow-flotante group-hover:block group-focus:block ${i === 0 ? "left-0" : i === datos.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2"}`}
                  >
                    <span className="cifra block text-sm font-semibold text-tinta">{pesos(d.valor)}</span>
                    <span className="block text-gris">
                      {d.facturas} {d.facturas === 1 ? "factura" : "facturas"} · {d.largo}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="flex gap-3 text-sm text-gris" aria-hidden="true">
        <div className="w-12 shrink-0" />
        <div className="flex flex-1 gap-2 sm:gap-4">
          {datos.map((d) => (
            <span key={d.clave} className={`flex-1 text-center ${d === actual ? "font-semibold text-verde" : ""}`}>
              {d.corto}
            </span>
          ))}
        </div>
      </div>
      <details className="text-sm">
        <summary className="inline-flex min-h-9 items-center rounded-lg text-gris hover:text-tinta">Ver como tabla</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-gris">
            <tr>
              <th className="py-1.5 font-medium">Mes</th>
              <th className="py-1.5 text-right font-medium">Facturas</th>
              <th className="py-1.5 text-right font-medium">Facturado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea-suave">
            {datos.map((d) => (
              <tr key={d.clave}>
                <td className="py-1.5 capitalize">{d.largo}</td>
                <td className="cifra py-1.5 text-right">{d.facturas}</td>
                <td className="cifra py-1.5 text-right">{pesos(d.valor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
