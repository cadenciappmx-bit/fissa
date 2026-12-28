"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { enviarSinReiniciar } from "@/components/enviar";
import { Aviso, Boton, Campo } from "@/components/ui";
import { buscarAyuda, type Articulo } from "@/lib/ayuda/articulos";
import { escribirnos, type EstadoMensaje } from "./acciones";

export function BuscadorAyuda({ articulos }: { articulos: Articulo[] }) {
  const [consulta, setConsulta] = useState("");
  const resultados = useMemo(() => buscarAyuda(consulta, articulos), [consulta, articulos]);
  const buscando = consulta.trim().length > 1;
  return (
    <div className="space-y-3">
      <label className="block">
        <span className="sr-only">Buscar en la ayuda</span>
        <input
          type="search"
          value={consulta}
          onChange={(e) => setConsulta(e.target.value)}
          placeholder="¿Qué necesitas? Por ejemplo: cancelar, recepción, deducible…"
          className="w-full rounded-xl border border-linea bg-white px-4 py-3 text-base outline-none focus:border-verde focus:ring-2 focus:ring-menta"
        />
      </label>
      {buscando && (
        <div aria-live="polite">
          {resultados.length === 0 ? (
            <p className="text-sm text-gris">No encontramos eso en la ayuda. Escríbenos abajo y te respondemos.</p>
          ) : (
            <ul className="divide-y divide-linea rounded-2xl border border-linea bg-white" aria-label="Resultados">
              {resultados.slice(0, 6).map((a) => (
                <li key={a.slug}>
                  <Link href={`/app/ayuda/${a.slug}`} className="block px-4 py-3 hover:bg-hueso">
                    <span className="block font-medium">{a.titulo}</span>
                    <span className="text-sm text-gris">{a.resumen}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function FormularioEscribirnos({ asunto = "", pagina }: { asunto?: string; pagina?: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoMensaje, FormData>(escribirnos, {});
  if (estado.ok) return <p className="text-sm text-verde" role="status">{estado.ok}</p>;
  return (
    <form action={accion} onSubmit={enviarSinReiniciar(accion)} className="space-y-3">
      {pagina && <input type="hidden" name="pagina" value={pagina} />}
      <Campo etiqueta="Asunto" name="asunto" defaultValue={asunto} required maxLength={120} />
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-tinta">Tu mensaje</span>
        <textarea
          name="mensaje"
          required
          rows={4}
          maxLength={4000}
          className="w-full rounded-xl border border-linea bg-white px-3 py-2.5 text-base outline-none focus:border-verde focus:ring-2 focus:ring-menta"
          placeholder="Cuéntanos qué intentabas hacer y qué pasó. No incluyas contraseñas ni la contraseña de tus sellos."
        />
      </label>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? "Enviando…" : "Mandar mensaje"}
      </Boton>
    </form>
  );
}
