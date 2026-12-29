import type { Metadata } from "next";
import Link from "next/link";
import { Icono } from "@/components/sistema/iconos";
import { Iniciales } from "@/components/sistema/iniciales";
import { Aviso, Boton, BotonLink, EncabezadoPagina, Etiqueta, estiloCampo, Vacio } from "@/components/ui";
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
      ? {
          OR: [{ nombre: { contains: q, mode: "insensitive" as const } }, { rfc: { contains: q.toUpperCase().replace(/\s/g, "") } }],
        }
      : {}),
  };
  const [pacientes, total, repetidos] = await Promise.all([
    db.paciente.findMany({
      where,
      orderBy: { nombre: "asc" },
      take: POR_PAGINA,
      include: {
        links: {
          where: { estado: "PENDIENTE", vence: { gt: ahora } },
          orderBy: { creado: "desc" },
          take: 1,
          select: { vence: true },
        },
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
      <EncabezadoPagina
        titulo="Pacientes"
        descripcion="Sus datos fiscales quedan guardados para la siguiente factura."
        acciones={
          <BotonLink href="/app/pacientes/nuevo" icono="UserPlus">
            Nuevo paciente
          </BotonLink>
        }
      />

      {parametros.borrado && <Aviso>Paciente borrado.</Aviso>}

      {total === 0 ? (
        <section className="rounded-tarjeta border border-linea bg-white shadow-tarjeta">
          <Vacio
            icono="Users"
            titulo="Todavía no tienes pacientes"
            accion={
              <BotonLink href="/app/pacientes/nuevo" icono="UserPlus">
                Agregar el primero
              </BotonLink>
            }
          >
            Captura sus datos tú o mándales un link: el paciente sube su constancia y sus datos llegan solos.
          </Vacio>
        </section>
      ) : (
        <>
          <section aria-label="Lista de pacientes" className="overflow-hidden rounded-tarjeta border border-linea bg-white shadow-tarjeta">
            <form role="search" className="flex gap-2 border-b border-linea-suave p-4 sm:p-5">
              <label className="relative min-w-0 flex-1">
                <Icono nombre="Search" className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-gris" />
                <input
                  type="search"
                  name="q"
                  defaultValue={q}
                  placeholder="Buscar por nombre o RFC"
                  aria-label="Buscar paciente"
                  className={`${estiloCampo} !pl-10`}
                />
              </label>
              <Boton variante="secundario">Buscar</Boton>
            </form>

            {pacientes.length === 0 ? (
              <Vacio icono="Search" titulo="Nadie coincide">
                No encontramos a nadie con «{q}». Prueba con otro nombre o RFC.
              </Vacio>
            ) : (
              <ul className="divide-y divide-linea-suave">
                {pacientes.map((p) => {
                  const link = p.links[0];
                  return (
                    <li key={p.id}>
                      <Link href={`/app/pacientes/${p.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-hueso/60 sm:px-5">
                        <Iniciales nombre={p.nombre} className="size-10 text-xs" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{p.nombre}</span>
                          <span className="cifra block text-sm text-gris">{p.rfc ?? "Sin datos fiscales"}</span>
                        </span>
                        <span className="hidden flex-wrap justify-end gap-1.5 sm:flex">
                          {p.rfc && rfcRepetidos.has(p.rfc) && <Etiqueta tono="ambar">RFC repetido</Etiqueta>}
                          {datosCompletos(p) ? (
                            <Etiqueta tono="verde">Listo para facturar</Etiqueta>
                          ) : (
                            !link && <Etiqueta tono="ambar">Faltan datos</Etiqueta>
                          )}
                          {link && <Etiqueta>Link enviado · vence {fechaCorta(link.vence)}</Etiqueta>}
                        </span>
                        <span className="sm:hidden">
                          {datosCompletos(p) ? (
                            <Icono nombre="CircleCheck" className="size-5 text-verde" />
                          ) : (
                            <Etiqueta tono="ambar">{link ? "Link enviado" : "Faltan datos"}</Etiqueta>
                          )}
                        </span>
                        <Icono nombre="ChevronRight" className="size-4 shrink-0 text-gris" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          {pacientes.length === POR_PAGINA && (
            <p className="text-sm text-gris">Se muestran los primeros {POR_PAGINA}. Busca para encontrar a los demás.</p>
          )}
        </>
      )}
    </div>
  );
}
