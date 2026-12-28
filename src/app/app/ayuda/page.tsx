import type { Metadata } from "next";
import Link from "next/link";
import { Etiqueta, Tarjeta } from "@/components/ui";
import { ARTICULOS, TEMAS } from "@/lib/ayuda/articulos";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { fechaCorta } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { BuscadorAyuda, FormularioEscribirnos } from "./formularios";

export const metadata: Metadata = { title: "Ayuda" };

export default async function Ayuda() {
  const { usuario } = await requerirProfesional();
  const esDueno = puede(usuario.rol, "configuracion");
  const articulos = ARTICULOS.filter((a) => esDueno || !a.soloDueno);
  const mensajes = await db.mensajeAyuda.findMany({ where: { usuarioId: usuario.id }, orderBy: { creado: "desc" }, take: 10 });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Ayuda</h1>
        <p className="text-gris">Respuestas cortas a lo que más se pregunta. Si no está aquí, escríbenos.</p>
      </div>

      <BuscadorAyuda articulos={articulos} />

      <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
        {TEMAS.map((tema) => {
          const lista = articulos.filter((a) => a.tema === tema);
          if (lista.length === 0) return null;
          return (
            <Tarjeta key={tema} className="space-y-2">
              <h2 className="font-semibold">{tema}</h2>
              <ul className="space-y-1.5 text-sm">
                {lista.map((a) => (
                  <li key={a.slug}>
                    <Link href={`/app/ayuda/${a.slug}`} className="text-verde hover:underline">
                      {a.titulo}
                    </Link>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          );
        })}
      </div>

      {mensajes.length > 0 && (
        <Tarjeta className="space-y-3">
          <h2 className="text-lg font-semibold">Tus mensajes</h2>
          <ul className="space-y-3" aria-label="Tus mensajes">
            {mensajes.map((m) => (
              <li key={m.id} className="space-y-2 rounded-xl border border-linea p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{m.asunto}</span>
                  <span className="flex items-center gap-2 text-gris">
                    {fechaCorta(m.creado)}
                    <Etiqueta tono={m.estado === "RESPONDIDO" ? "verde" : "gris"}>{m.estado === "RESPONDIDO" ? "Respondido" : "Lo estamos viendo"}</Etiqueta>
                  </span>
                </div>
                <p className="whitespace-pre-line text-gris">{m.mensaje}</p>
                {m.respuesta && (
                  <div className="rounded-lg bg-menta p-3">
                    <p className="mb-1 font-medium">Respuesta de fissa</p>
                    <p className="whitespace-pre-line">{m.respuesta}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}

      <Tarjeta className="space-y-3" id="escribenos">
        <div>
          <h2 className="text-lg font-semibold">Escríbenos</h2>
          <p className="text-sm text-gris">Te responde una persona en un día hábil. La respuesta te llega aquí y a tu correo ({usuario.email}).</p>
        </div>
        <FormularioEscribirnos pagina="/app/ayuda" />
      </Tarjeta>

      <p className="text-xs text-gris">Los avisos y la ayuda de fissa son informativos y no sustituyen a un contador.</p>
    </div>
  );
}
