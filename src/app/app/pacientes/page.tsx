import type { Metadata } from "next";
import Link from "next/link";
import { Aviso, BotonLink, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { fechaCorta } from "@/lib/fechas";
import { datosCompletos } from "@/lib/pacientes/datos";

export const metadata: Metadata = { title: "Pacientes" };

const POR_PAGINA = 100;

export default async function Pacientes({ searchParams }: PageProps<"/app/pacientes">) {
  const { profesional } = await requerirProfesional("pacientes");
  const parametros = await searchParams;
  const q = typeof parametros.q === "string" ? parametros.q.trim().slice(0, 80) : "";
  const ahora = new Date();

  const where = {
    profesionalId: profesional.id,
    ...(q
      ? { OR: [{ nombre: { contains: q, mode: "insensitive" as const } }, { rfc: { contains: q.toUpperCase().replace(/\s/g, "") } }] }
      : {}),
  };
  const [pacientes, total, repetidos] = await Promise.all([
    db.paciente.findMany({
      where,
      orderBy: { nombre: "asc" },
      take: POR_PAGINA,
      include: {
        links: { where: { estado: "PENDIENTE", vence: { gt: ahora } }, orderBy: { creado: "desc" }, take: 1, select: { vence: true } },
      },
    }),
    db.paciente.count({ where: { profesionalId: profesional.id } }),
    db.paciente.groupBy({
      by: ["rfc"],
      where: { profesionalId: profesional.id, rfc: { not: null } },
      having: { rfc: { _count: { gt: 1 } } },
    }),
  ]);
  const rfcRepetidos = new Set(repetidos.map((r) => r.rfc));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Pacientes</h1>
          <p className="text-gris">Sus datos fiscales quedan guardados para la siguiente factura.</p>
        </div>
        <BotonLink href="/app/pacientes/nuevo">Nuevo paciente</BotonLink>
      </div>

      {parametros.borrado && <Aviso>Paciente borrado.</Aviso>}

      {total === 0 ? (
        <Tarjeta className="space-y-3 text-center">
          <p className="font-semibold">Todavía no tienes pacientes</p>
          <p className="text-sm text-gris">
            Captura sus datos tú o mándales un link: el paciente sube su constancia y sus datos llegan solos.
          </p>
          <div>
            <BotonLink href="/app/pacientes/nuevo">Agregar el primero</BotonLink>
          </div>
        </Tarjeta>
      ) : (
        <>
          <form role="search" className="flex gap-2">
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Buscar por nombre o RFC"
              aria-label="Buscar paciente"
              className="min-w-0 flex-1 rounded-xl border border-linea bg-white px-3 py-2.5 text-base outline-none focus:border-verde focus:ring-2 focus:ring-menta"
            />
            <button className="rounded-xl border border-linea bg-white px-4 text-sm font-semibold hover:border-verde hover:text-verde">Buscar</button>
          </form>

          {pacientes.length === 0 ? (
            <p className="text-gris">Nadie coincide con «{q}».</p>
          ) : (
            <ul className="divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-white">
              {pacientes.map((p) => {
                const link = p.links[0];
                return (
                  <li key={p.id}>
                    <Link href={`/app/pacientes/${p.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 hover:bg-hueso">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{p.nombre}</span>
                        <span className="block text-sm text-gris">{p.rfc ?? "Sin datos fiscales"}</span>
                      </span>
                      <span className="flex flex-wrap gap-1.5">
                        {p.rfc && rfcRepetidos.has(p.rfc) && <Etiqueta tono="ambar">RFC repetido</Etiqueta>}
                        {datosCompletos(p) ? (
                          <Etiqueta tono="verde">Listo para facturar</Etiqueta>
                        ) : (
                          !link && <Etiqueta tono="ambar">Faltan datos</Etiqueta>
                        )}
                        {link && <Etiqueta>Link enviado · vence {fechaCorta(link.vence)}</Etiqueta>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {pacientes.length === POR_PAGINA && <p className="text-sm text-gris">Se muestran los primeros {POR_PAGINA}. Busca para encontrar a los demás.</p>}
        </>
      )}
    </div>
  );
}
