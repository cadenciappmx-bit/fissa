import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Etiqueta, Tarjeta } from "@/components/ui";
import type { EstadoOrganizacion } from "@/lib/facturacion/facturapi";

const PENDIENTE: Record<EstadoOrganizacion["pendientes"][number], string> = {
  legal: "datos fiscales",
  certificate: "sellos (CSD)",
  manifiesto: "carta manifiesto",
};
/** El id de la organización no es secreto, pero tampoco hace falta mostrarlo completo. */
function organizacionEnPalabras(id: string | null): string {
  if (!id) return "Aún sin organización de timbrado (no ha terminado el alta).";
  if (id.startsWith("sim_")) return "Simulador de Fissa (pruebas).";
  if (id === "fapi_org_unica") return "FacturAPI, organización única de Fissa (sin su propio RFC).";
  return `FacturAPI, su propia organización (…${id.slice(-6)}).`;
}
import { requerirUsuario } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaConAnio, fechaCorta } from "@/lib/fechas";
import { NOMBRE_ROL } from "@/lib/permisos";
import { PLAN, etiquetaEstado, fechaDelPlan, nombreCiclo, nombrePeriodo, periodoDe, periodoPorPagar, periodoSiguiente } from "@/lib/plan";
import { cuentaDe, timbresDelPeriodo } from "@/lib/plan-datos";
import { profesionPorClave } from "@/lib/profesiones";
import { BotonQuitarPago, FormularioNota, FormularioPago, FormularioPrueba } from "../../clientes-formularios";

export const metadata: Metadata = { title: "Cliente" };

function mesesAtras(periodo: string, n: number) {
  const [a, m] = periodo.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(a, m - 1 - i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export default async function Cliente({ params }: PageProps<"/admin/clientes/[id]">) {
  await requerirUsuario("administracion");
  const { id } = await params;
  const p = await db.profesional.findUnique({
    where: { id },
    include: {
      usuarios: { orderBy: { creado: "asc" }, select: { id: true, nombre: true, email: true, rol: true, activo: true, ultimoAcceso: true } },
      suscripciones: { orderBy: { periodo: "desc" } },
      mensajes: { where: { tema: "pago", estado: "ABIERTO" }, orderBy: { creado: "desc" } },
      _count: { select: { facturas: true, pacientes: true, consultorios: true } },
    },
  });
  if (!p) notFound();
  const ahora = new Date();
  const cuenta = await cuentaDe(db, id, ahora);
  const actual = periodoDe(ahora);
  const meses = mesesAtras(actual, 6);
  const timbres = await Promise.all(meses.map(async (m) => ({ m, n: (await timbresDelPeriodo(db, m, id)).get(id) ?? 0 })));
  const e = cuenta.estado;
  const etiqueta = etiquetaEstado(e);
  const cubierto = fechaDelPlan(e);
  const porPagar = periodoPorPagar(e, ahora);
  const avisos = p.mensajes;
  const avisados = avisos.map((a) => (a.datos as { periodo?: string } | null)?.periodo).filter((x): x is string => !!x);
  const periodos = Array.from(new Set([porPagar, periodoSiguiente(porPagar), actual, ...avisados, ...mesesAtras(actual, 4).slice(1)])).map((v) => ({ valor: v, texto: nombreCiclo(v, e.ancla, true) }));
  const hoy = new Date(ahora.getTime() - 6 * 3_600_000).toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <nav className="text-sm text-gris">
        <Link href="/admin" className="hover:text-verde">
          Clientes
        </Link>{" "}
        / {p.nombre}
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="titulo-pagina">{p.nombre}</h1>
          <p className="text-gris">
            {profesionPorClave(p.profesion)?.nombre ?? p.profesion} · RFC {p.rfc ?? "sin capturar"} · régimen {p.regimenFiscal ?? "—"} · desde el {fechaConAnio(p.creado)}
          </p>
        </div>
        <Etiqueta tono={etiqueta.tono}>{etiqueta.texto}</Etiqueta>
      </div>

      <div className="grid gap-4 sm:grid-cols-4 [&>*]:min-w-0">
        <Tarjeta>
          <p className="text-sm text-gris">Paga al mes</p>
          <p className="font-marca text-2xl font-semibold">{pesos(cuenta.monto)}</p>
          <p className="text-xs text-gris">{cuenta.adicionales} profesionales adicionales</p>
        </Tarjeta>
        <Tarjeta>
          <p className="text-sm text-gris">{cubierto.texto}</p>
          <p className="font-marca text-2xl font-semibold">{fechaCorta(cubierto.fecha)}</p>
          {e.estado === "POR_PAGAR" && <p className="text-xs text-gris">Factura hasta el {fechaCorta(e.limite)}</p>}
          {cuenta.usoPrueba && (
            <p className={`text-xs ${cuenta.usoPrueba.quedan === 0 ? "text-error" : "text-gris"}`}>
              {cuenta.usoPrueba.usadas} de {cuenta.usoPrueba.limite} facturas de prueba
              {cuenta.usoPrueba.quedan === 0 && " · tope alcanzado (un pago o una cortesía lo quita)"}
            </p>
          )}
          {cuenta.usoPrueba?.rfcConPrueba && (
            <p className="text-xs text-error">
              Sin prueba: su RFC ya la tuvo en{" "}
              <Link href={`/admin/clientes/${cuenta.usoPrueba.rfcConPrueba.id}`} className="underline">
                {cuenta.usoPrueba.rfcConPrueba.nombre}
              </Link>{" "}
              (un pago o una cortesía lo quita)
            </p>
          )}
        </Tarjeta>
        <Tarjeta>
          <p className="text-sm text-gris">Timbres este mes</p>
          <p className={`font-marca text-2xl font-semibold ${cuenta.timbres > PLAN.usoJusto ? "text-error" : ""}`}>{cuenta.timbres}</p>
          <p className="text-xs text-gris">Uso justo: {PLAN.usoJusto}</p>
        </Tarjeta>
        <Tarjeta>
          <p className="text-sm text-gris">En su cuenta</p>
          <p className="font-marca text-2xl font-semibold">{p._count.facturas}</p>
          <p className="text-xs text-gris">
            facturas · {p._count.pacientes} pacientes · {p._count.consultorios} consultorios
          </p>
        </Tarjeta>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Tarjeta className="space-y-4">
          <h2 className="titulo-seccion">Pagos</h2>
          {avisos.map((a) => {
            const d = (a.datos ?? {}) as { periodo?: string; monto?: number; referencia?: string };
            return (
              <div key={a.id} className="space-y-2 rounded-xl border border-ambar bg-ambar-claro p-3">
                <p className="text-sm">
                  <strong>Aviso del cliente</strong> ({fechaCorta(a.creado)}): {a.mensaje}
                </p>
                <FormularioPago profesionalId={p.id} periodos={periodos} monto={cuenta.monto.toFixed(2)} hoy={hoy} aviso={{ id: a.id, ...d }} />
              </div>
            );
          })}
          {avisos.length === 0 && <FormularioPago profesionalId={p.id} periodos={periodos} monto={cuenta.monto.toFixed(2)} hoy={hoy} />}
          <ul className="divide-y divide-linea text-sm" aria-label="Pagos registrados">
            {p.suscripciones.length === 0 && <li className="py-2 text-gris">Sin pagos registrados.</li>}
            {p.suscripciones.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-medium">{nombreCiclo(s.periodo, e.ancla, true)}</span>{" "}
                  <span className="text-gris">
                    · {Number(s.monto) === 0 ? "cortesía" : pesos(Number(s.monto))}
                    {s.fechaPago && ` · ${fechaCorta(s.fechaPago)}`}
                    {s.referencia && ` · ref. ${s.referencia}`}
                    {s.registradoPor && ` · ${s.registradoPor}`}
                  </span>
                </span>
                <BotonQuitarPago profesionalId={p.id} periodo={s.periodo} texto={nombreCiclo(s.periodo, e.ancla)} />
              </li>
            ))}
          </ul>
          <div className="border-t border-linea pt-4">
            <FormularioPrueba profesionalId={p.id} />
          </div>
        </Tarjeta>

        <div className="space-y-4">
          <Tarjeta className="space-y-3">
            <h2 className="titulo-seccion">Usuarios</h2>
            <ul className="divide-y divide-linea text-sm">
              {p.usuarios.map((u) => (
                <li key={u.id} className="py-2">
                  <span className="font-medium">{u.nombre}</span> {!u.activo && <Etiqueta tono="ambar">Desactivado</Etiqueta>}
                  <span className="block text-gris">
                    {u.email} · {NOMBRE_ROL[u.rol]} · {u.ultimoAcceso ? `entró el ${fechaCorta(u.ultimoAcceso)}` : "no ha entrado"}
                  </span>
                </li>
              ))}
            </ul>
          </Tarjeta>
          <Tarjeta className="space-y-3">
            <h2 className="titulo-seccion">Timbres por mes</h2>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-linea">
                {timbres.map((t) => (
                  <tr key={t.m}>
                    <td className="py-1.5 capitalize">{nombrePeriodo(t.m)}</td>
                    <td className="py-1.5 text-right tabular-nums">{t.n}</td>
                    <td className="py-1.5 text-right text-gris tabular-nums">≈ {pesos(t.n * PLAN.costoTimbre)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Tarjeta>
          <Tarjeta className="space-y-2">
            <h2 className="titulo-seccion">Timbrado</h2>
            <p className="text-sm">{organizacionEnPalabras(p.facturapiOrgId)}</p>
            {(() => {
              const est = p.facturapiEstado as EstadoOrganizacion | null;
              if (!est) return <p className="text-sm text-gris">Sin consultar el estado en FacturAPI.</p>;
              return (
                <p className="text-sm text-gris">
                  {est.listaParaProduccion ? "Lista para producción" : `Le falta: ${est.pendientes.map((k) => PENDIENTE[k]).join(", ") || "—"}`}
                  {est.rfc && ` · RFC en FacturAPI ${est.rfc}`}
                  {p.facturapiRevisado && ` · revisado el ${fechaCorta(p.facturapiRevisado)}`}
                </p>
              );
            })()}
          </Tarjeta>
          <Tarjeta>
            <FormularioNota profesionalId={p.id} nota={p.notaAdmin ?? ""} />
          </Tarjeta>
        </div>
      </div>
    </div>
  );
}
