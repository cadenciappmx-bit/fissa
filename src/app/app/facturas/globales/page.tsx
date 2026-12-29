import type { Metadata } from "next";
import Link from "next/link";
import { Aviso, BotonLink, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { conPunto, fechaConHora } from "@/lib/fechas";
import { generarGlobalesPendientes } from "@/lib/facturacion/global";
import { NOMBRE_PERIODICIDAD, periodoDe, plazoGlobal } from "@/lib/fiscal/periodos";
import { puede } from "@/lib/permisos";
import { ESTADO_GLOBAL } from "../etiquetas";
import { BotonTimbrarGlobales, FormularioPeriodicidad } from "./formularios";

export const metadata: Metadata = { title: "Facturas globales" };

export default async function Globales({ searchParams }: PageProps<"/app/facturas/globales">) {
  const { capturadas } = await searchParams;
  const { usuario, profesional: sesion } = await requerirProfesional("facturar");
  // Por si el cron no ha corrido: las de periodos cerrados se arman y se timbran al abrir esta página.
  await generarGlobalesPendientes({ profesionalId: sesion.id });
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: sesion.id } });
  const [globales, sueltas, consultorios] = await Promise.all([
    db.facturaGlobal.findMany({
      where: { profesionalId: profesional.id },
      orderBy: [{ inicio: "desc" }, { creado: "desc" }],
      take: 100,
      include: { consultorio: { select: { nombre: true } }, _count: { select: { ventas: { where: { estado: "VENTA_PUBLICO" } } } } },
    }),
    db.factura.findMany({
      where: { profesionalId: profesional.id, estado: "VENTA_PUBLICO", facturaGlobalId: null },
      select: { creado: true, total: true, consultorioId: true },
    }),
    db.consultorio.count({ where: { profesionalId: profesional.id } }),
  ]);
  const periodicidad = profesional.periodicidadGlobal;
  // Ventas que esperan el cierre de su periodo, agrupadas por periodo.
  const enCurso = new Map<string, { nombre: string; plazo: Date; ventas: number; monto: number }>();
  for (const v of sueltas) {
    const p = periodoDe(v.creado, periodicidad);
    const g = enCurso.get(p.nombre) ?? { nombre: p.nombre, plazo: plazoGlobal(p), ventas: 0, monto: 0 };
    g.ventas++;
    g.monto += Number(v.total);
    enCurso.set(p.nombre, g);
  }
  const conError = globales.filter((g) => g.estado === "ABIERTA" && g.error);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/app/facturas" className="text-sm text-verde hover:underline">
          ← Facturas
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">Facturas globales</h1>
        <p className="text-gris">
          Las ventas al público (de quien no pidió factura) se juntan en una factura global a «Público en general». Fissa la hace y la
          timbra sola al cierre de cada periodo; el SAT da 24 horas.
        </p>
      </div>

      {conError.length > 0 && (
        <Aviso tipo="error" titulo="Una factura global no se pudo timbrar">
          {conError[0].error} Revisa y vuelve a intentar.
          <div className="mt-3">
            <BotonTimbrarGlobales texto="Volver a intentar" />
          </div>
        </Aviso>
      )}

      {typeof capturadas === "string" && /^\d+$/.test(capturadas) && (
        <Aviso titulo={capturadas === "1" ? "Registramos 1 venta al público" : `Registramos ${capturadas} ventas al público`}>
          Ya están en curso: entran solas en tu factura global al cierre del periodo.
        </Aviso>
      )}

      <Tarjeta className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">En curso</h2>
          <BotonLink href="/app/facturas/globales/capturar" variante="secundario">
            Registrar varias ventas
          </BotonLink>
        </div>
        {enCurso.size === 0 ? (
          <p className="text-sm text-gris">No hay ventas al público esperando su factura global.</p>
        ) : (
          <ul className="space-y-2">
            {[...enCurso.values()].map((g) => (
              <li key={g.nombre} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-hueso px-4 py-3 text-sm">
                <span>
                  <strong>{g.nombre}</strong> · {g.ventas === 1 ? "1 venta" : `${g.ventas} ventas`}
                  <span className="block text-gris">Se timbra sola a más tardar el {conPunto(fechaConHora(g.plazo))}</span>
                </span>
                <span className="font-semibold">{pesos(g.monto)}</span>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <section className="space-y-3" aria-label="Facturas globales timbradas">
        <h2 className="text-lg font-semibold">Hechas</h2>
        {globales.length === 0 ? (
          <p className="text-sm text-gris">Aún no hay facturas globales.</p>
        ) : (
          <ul className="divide-y divide-linea overflow-hidden rounded-2xl border border-linea bg-white">
            {globales.map((g) => {
              const e = ESTADO_GLOBAL[g.estado];
              return (
                <li key={g.id}>
                  <Link href={`/app/facturas/globales/${g.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-hueso">
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {g.folio ? `Global ${g.serie}-${g.folio}` : "Global sin folio aún"} · {periodoDe(g.inicio, g.periodicidad).nombre}
                      </span>
                      <span className="block text-sm text-gris">
                        {NOMBRE_PERIODICIDAD[g.periodicidad]}
                        {consultorios > 1 ? ` · ${g.consultorio.nombre}` : ""}
                        {g.estado !== "CANCELADA" ? ` · ${g._count.ventas === 1 ? "1 venta" : `${g._count.ventas} ventas`}` : ""}
                        {g.estado === "CANCELADA" && g.motivoCancelacion === "04" ? " · se reexpidió sin la venta que se facturó a un paciente" : ""}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <Etiqueta tono={g.error && g.estado === "ABIERTA" ? "ambar" : e.tono}>{g.error && g.estado === "ABIERTA" ? "Con error" : e.texto}</Etiqueta>
                      {g.estado !== "ABIERTA" && (
                        <span className={`font-semibold ${g.estado === "CANCELADA" ? "text-gris line-through" : ""}`}>{pesos(g.total)}</span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Tarjeta className="space-y-3">
        <h2 className="text-lg font-semibold">Cada cuánto</h2>
        {puede(usuario.rol, "configuracion") ? (
          <FormularioPeriodicidad actual={periodicidad} />
        ) : (
          <p className="text-sm text-gris">Se hace {NOMBRE_PERIODICIDAD[periodicidad].toLowerCase()}. Solo el titular de la cuenta lo puede cambiar.</p>
        )}
      </Tarjeta>
    </div>
  );
}
