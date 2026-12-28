import type { Metadata } from "next";
import Link from "next/link";
import { Etiqueta, Tarjeta } from "@/components/ui";
import { requerirUsuario } from "@/lib/auth";
import { db } from "@/lib/db";
import { fechaConHora } from "@/lib/fechas";
import { FormularioRespuesta } from "../clientes-formularios";

export const metadata: Metadata = { title: "Mensajes" };

export default async function Mensajes({ searchParams }: PageProps<"/admin/mensajes">) {
  await requerirUsuario("administracion");
  const { ver } = await searchParams;
  const respondidos = ver === "respondidos";
  const mensajes = await db.mensajeAyuda.findMany({
    where: { estado: respondidos ? "RESPONDIDO" : "ABIERTO" },
    orderBy: { creado: respondidos ? "desc" : "asc" },
    take: 100,
    include: { profesional: { select: { id: true, nombre: true } } },
  });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Mensajes</h1>
        <p className="text-gris">Lo que escriben desde Ayuda y los avisos de pago. Los avisos de pago se confirman en la ficha del cliente.</p>
      </div>
      <nav className="flex gap-2" aria-label="Filtrar mensajes">
        {[
          { href: "/admin/mensajes", t: "Sin responder", activo: !respondidos },
          { href: "/admin/mensajes?ver=respondidos", t: "Respondidos", activo: respondidos },
        ].map((f) => (
          <Link key={f.href} href={f.href} aria-current={f.activo ? "page" : undefined} className={`rounded-full px-3 py-1.5 text-sm font-medium ${f.activo ? "bg-menta text-verde" : "bg-white text-gris hover:text-tinta"}`}>
            {f.t}
          </Link>
        ))}
      </nav>
      {mensajes.length === 0 && <p className="text-gris">{respondidos ? "Aún no hay mensajes respondidos." : "No hay mensajes por responder."}</p>}
      <ul className="space-y-4">
        {mensajes.map((m) => (
          <li key={m.id}>
            <Tarjeta className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{m.asunto}</p>
                  <p className="text-sm text-gris">
                    <Link href={`/admin/clientes/${m.profesional.id}`} className="text-verde hover:underline">
                      {m.profesional.nombre}
                    </Link>{" "}
                    · {m.usuarioEmail} · {fechaConHora(m.creado)}
                    {m.pagina && ` · desde ${m.pagina}`}
                  </p>
                </div>
                {m.tema === "pago" && <Etiqueta tono="ambar">Aviso de pago</Etiqueta>}
              </div>
              <p className="whitespace-pre-line text-sm">{m.mensaje}</p>
              {m.respuesta ? (
                <div className="rounded-lg bg-menta p-3 text-sm">
                  <p className="mb-1 font-medium">
                    Respuesta de {m.respondidoPor}
                    {m.respondido && ` · ${fechaConHora(m.respondido)}`}
                  </p>
                  <p className="whitespace-pre-line">{m.respuesta}</p>
                </div>
              ) : m.tema === "pago" ? (
                <Link href={`/admin/clientes/${m.profesional.id}`} className="inline-block font-semibold text-verde">
                  Confirmar el pago en su ficha →
                </Link>
              ) : (
                <FormularioRespuesta id={m.id} />
              )}
            </Tarjeta>
          </li>
        ))}
      </ul>
    </div>
  );
}
