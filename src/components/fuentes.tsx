import type { Fuente } from "@/lib/fiscal/catalogo-parser";

export function Fuentes({ fuentes }: { fuentes: unknown }) {
  const lista = Array.isArray(fuentes) ? (fuentes as Fuente[]) : [];
  return (
    <span className="flex flex-wrap gap-x-2">
      {lista.map((f, i) =>
        f.url ? (
          <a key={i} href={f.url} target="_blank" rel="noreferrer" className="text-verde underline">
            {f.etiqueta}
          </a>
        ) : (
          <span key={i}>{f.etiqueta}</span>
        ),
      )}
    </span>
  );
}
