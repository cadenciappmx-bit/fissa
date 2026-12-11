import { pesos } from "@/lib/dinero";

// Columnas de lo facturado por mes. Una sola serie (el verde de la marca), sin leyenda:
// el título dice qué es. Cada columna tiene su globo al pasar el mouse o con el teclado,
// solo el mes actual lleva su cifra encima y la tabla tiene todos los valores.

export type DatoMes = { clave: string; corto: string; largo: string; valor: number; facturas: number };

function techoRedondo(maximo: number): number {
  if (maximo <= 0) return 1000;
  const potencia = 10 ** Math.floor(Math.log10(maximo));
  for (const paso of [1, 2, 2.5, 5, 10]) if (paso * potencia >= maximo) return paso * potencia;
  return 10 * potencia;
}

function compacto(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toLocaleString("es-MX", { maximumFractionDigits: 1 })} M`;
  if (n >= 10_000) return `$${(n / 1000).toLocaleString("es-MX", { maximumFractionDigits: 1 })} mil`;
  return `$${n.toLocaleString("es-MX", { maximumFractionDigits: 0 })}`;
}

export function GraficaMeses({ datos, titulo }: { datos: DatoMes[]; titulo: string }) {
  const techo = techoRedondo(Math.max(...datos.map((d) => d.valor)));
  const marcas = [techo, techo / 2, 0];
  const actual = datos[datos.length - 1];

  return (
    <figure className="space-y-3">
      <figcaption className="text-sm font-semibold">{titulo}</figcaption>
      <div className="flex gap-2" aria-hidden="true">
        {/* Eje: tres marcas redondas */}
        <div className="relative h-36 w-14 shrink-0 text-right text-xs text-gris">
          {marcas.map((m, i) => (
            <span key={m} className="absolute right-0 -translate-y-1/2" style={{ top: `${(i / 2) * 100}%` }}>
              {compacto(m)}
            </span>
          ))}
        </div>
        <div className="relative h-36 flex-1">
          {marcas.map((m, i) => (
            <div key={m} className="absolute inset-x-0 border-t border-linea" style={{ top: `${(i / 2) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end">
            {datos.map((d, i) => {
              const alto = (d.valor / techo) * 100;
              const esActual = d === actual;
              return (
                <div
                  key={d.clave}
                  tabIndex={0}
                  className="group relative flex h-full flex-1 items-end justify-center outline-none"
                  aria-label={`${d.largo}: ${pesos(d.valor)}, ${d.facturas} ${d.facturas === 1 ? "factura" : "facturas"}`}
                >
                  {d.valor > 0 && (
                    <div
                      className="relative w-full max-w-6 rounded-t-[4px] bg-verde transition-opacity group-hover:opacity-80 group-focus:opacity-80"
                      style={{ height: `${alto}%` }}
                    >
                      {esActual && (
                        <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap text-xs font-semibold text-tinta">
                          {compacto(d.valor)}
                        </span>
                      )}
                    </div>
                  )}
                  <div
                    role="tooltip"
                    className={`pointer-events-none absolute bottom-full z-10 mb-6 hidden whitespace-nowrap rounded-lg border border-linea bg-white px-3 py-2 text-xs shadow-sm group-hover:block group-focus:block ${i === 0 ? "left-0" : i === datos.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2"}`}
                  >
                    <span className="block text-sm font-semibold text-tinta">{pesos(d.valor)}</span>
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
      <div className="flex gap-2 text-xs text-gris" aria-hidden="true">
        <div className="w-14 shrink-0" />
        <div className="flex flex-1">
          {datos.map((d) => (
            <span key={d.clave} className={`flex-1 text-center ${d === actual ? "font-semibold text-tinta" : ""}`}>
              {d.corto}
            </span>
          ))}
        </div>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-gris hover:text-tinta">Ver como tabla</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-gris">
            <tr>
              <th className="py-1 font-medium">Mes</th>
              <th className="py-1 text-right font-medium">Facturas</th>
              <th className="py-1 text-right font-medium">Facturado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {datos.map((d) => (
              <tr key={d.clave}>
                <td className="py-1 capitalize">{d.largo}</td>
                <td className="py-1 text-right tabular-nums">{d.facturas}</td>
                <td className="py-1 text-right tabular-nums">{pesos(d.valor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
