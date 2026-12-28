import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { ES_BORRADOR, VERSION_LEGAL, pendientesDe, type DocumentoLegal } from "@/lib/legal";
import { fechaConAnio } from "@/lib/fechas";

/** Marca en ámbar lo que falta llenar (⟦…⟧), para que no se publique sin completar. */
function texto(t: string): ReactNode {
  return t.split(/(⟦[^⟧]+⟧)/g).map((parte, i) =>
    parte.startsWith("⟦") ? (
      <mark key={i} className="rounded bg-ambar-claro px-1 text-tinta">
        {parte.slice(1, -1)}
      </mark>
    ) : (
      <Fragment key={i}>{parte}</Fragment>
    ),
  );
}

export function PaginaLegal({ doc }: { doc: DocumentoLegal }) {
  const faltan = pendientesDe(doc);
  return (
    <article className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold">{doc.titulo}</h1>
        <p className="text-gris">{doc.resumen}</p>
        <p className="text-sm text-gris">Última actualización: {fechaConAnio(new Date(`${VERSION_LEGAL}T12:00:00Z`))}.</p>
        {ES_BORRADOR && (
          <div role="note" className="rounded-xl border border-ambar bg-ambar-claro px-4 py-3 text-sm">
            <p className="font-semibold">Borrador en revisión legal.</p>
            <p>
              Este texto describe lo que Fissa hace hoy y lo está revisando un abogado
              {faltan.length > 0 && `; lo marcado en amarillo está por completar (${faltan.length})`}.
            </p>
          </div>
        )}
      </header>
      {doc.secciones.map((s) => (
        <section key={s.titulo} className="space-y-3">
          <h2 className="text-xl font-semibold">{s.titulo}</h2>
          {s.bloques.map((b, i) =>
            typeof b === "string" ? (
              <p key={i} className="leading-relaxed">
                {texto(b)}
              </p>
            ) : (
              <ul key={i} className="list-disc space-y-1.5 pl-5 leading-relaxed">
                {b.lista.map((l) => (
                  <li key={l}>{texto(l)}</li>
                ))}
              </ul>
            ),
          )}
        </section>
      ))}
    </article>
  );
}

/** Enlaces a los documentos legales, para pies de página. */
export function EnlacesLegales({ className = "" }: { className?: string }) {
  return (
    <nav aria-label="Documentos legales" className={`flex flex-wrap gap-x-4 gap-y-1 ${className}`}>
      <Link href="/privacidad" className="hover:text-verde">
        Aviso de privacidad
      </Link>
      <Link href="/terminos" className="hover:text-verde">
        Términos de uso
      </Link>
    </nav>
  );
}
