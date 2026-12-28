import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BotonLink, Tarjeta } from "@/components/ui";
import { ARTICULOS, articuloPorSlug } from "@/lib/ayuda/articulos";
import { requerirProfesional } from "@/lib/auth";
import { puede } from "@/lib/permisos";
import { FormularioEscribirnos } from "../formularios";

export async function generateMetadata({ params }: PageProps<"/app/ayuda/[slug]">): Promise<Metadata> {
  const a = articuloPorSlug((await params).slug);
  return { title: a ? `${a.titulo} · Ayuda` : "Ayuda" };
}

export default async function ArticuloAyuda({ params }: PageProps<"/app/ayuda/[slug]">) {
  const { usuario } = await requerirProfesional();
  const a = articuloPorSlug((await params).slug);
  const esDueno = puede(usuario.rol, "configuracion");
  if (!a || (a.soloDueno && !esDueno)) notFound();
  const relacionados = ARTICULOS.filter((x) => x.tema === a.tema && x.slug !== a.slug && (esDueno || !x.soloDueno)).slice(0, 3);

  return (
    <div className="space-y-6">
      <nav className="text-sm text-gris">
        <Link href="/app/ayuda" className="hover:text-verde">
          Ayuda
        </Link>{" "}
        / {a.tema}
      </nav>
      <article className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold">{a.titulo}</h1>
          <p className="text-lg text-gris">{a.resumen}</p>
        </div>
        <Tarjeta className="space-y-3 leading-relaxed">
          {a.parrafos.map((p) => (
            <p key={p}>{p}</p>
          ))}
          {a.pasos && (
            <ol className="list-decimal space-y-2 pl-5">
              {a.pasos.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
          )}
          {a.ir && (
            <div className="pt-2">
              <BotonLink href={a.ir.href}>{a.ir.texto}</BotonLink>
            </div>
          )}
        </Tarjeta>
      </article>

      {relacionados.length > 0 && (
        <div className="space-y-2">
          <h2 className="font-semibold">También te puede servir</h2>
          <ul className="space-y-1 text-sm">
            {relacionados.map((r) => (
              <li key={r.slug}>
                <Link href={`/app/ayuda/${r.slug}`} className="text-verde hover:underline">
                  {r.titulo}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Tarjeta className="space-y-3">
        <h2 className="text-lg font-semibold">¿No resolvió tu duda?</h2>
        <FormularioEscribirnos asunto={`Duda: ${a.titulo}`} pagina={`/app/ayuda/${a.slug}`} />
      </Tarjeta>
    </div>
  );
}
