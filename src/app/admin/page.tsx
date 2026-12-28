import type { Metadata } from "next";
import Link from "next/link";
import { Aviso, Etiqueta, Tarjeta } from "@/components/ui";
import { cifrasAdmin, listaClientes } from "@/lib/admin/clientes";
import { pesos } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import { ETIQUETA_ESTADO, PLAN, nombrePeriodo } from "@/lib/plan";
import { requerirUsuario } from "@/lib/auth";
import { edicionVigente } from "@/lib/catalogo/base";
import { metricas } from "@/lib/compras/servicio";
import { db } from "@/lib/db";
import { profesionPorClave } from "@/lib/profesiones";

export const metadata: Metadata = { title: "Administración" };

const FILTROS = [
  { clave: "todos", texto: "Todos" },
  { clave: "PRUEBA", texto: "En prueba" },
  { clave: "ACTIVA", texto: "Al corriente" },
  { clave: "POR_PAGAR", texto: "Por pagar" },
  { clave: "VENCIDA", texto: "Vencidas" },
] as const;

export default async function AdminInicio({ searchParams }: PageProps<"/admin">) {
  await requerirUsuario("administracion");
  const { ver } = await searchParams;
  const ahora = new Date();
  const [clientes, vigente, abiertas, mensajes, m] = await Promise.all([
    listaClientes(db, ahora),
    edicionVigente(db),
    db.solicitudRevision.count({ where: { estado: "ABIERTA" } }),
    db.mensajeAyuda.count({ where: { estado: "ABIERTO" } }),
    metricas(db),
  ]);
  const c = await cifrasAdmin(db, clientes, ahora);
  const filtro = FILTROS.find((f) => f.clave === ver)?.clave ?? "todos";
  const lista = filtro === "todos" ? clientes : clientes.filter((x) => x.estado.estado === filtro);
  const identificados = m.reutilizados + m.porLote + m.conPregunta + m.aRevision;
  const pct = (n: number) => (identificados ? `${Math.round((n / identificados) * 100)}%` : "—");

  const cifras = [
    { t: "Clientes", v: String(c.clientes), n: `${c.activos} al corriente · ${c.prueba} en prueba` },
    { t: "Por cobrar", v: String(c.porPagar + c.vencidas), n: `${c.porPagar} por pagar · ${c.vencidas} vencidas` },
    { t: `Cobrado en ${nombrePeriodo(c.periodo)}`, v: pesos(c.cobrado), n: "Pagos registrados de este mes" },
    { t: "Timbres del mes", v: String(c.timbres), n: `≈ ${pesos(c.costoTimbres)} de timbrado${c.sobreUsoJusto ? ` · ${c.sobreUsoJusto} sobre uso justo` : ""}` },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Clientes</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
        {cifras.map((x) => (
          <Tarjeta key={x.t}>
            <p className="text-sm text-gris">{x.t}</p>
            <p className="font-marca text-3xl font-semibold">{x.v}</p>
            <p className="text-xs text-gris">{x.n}</p>
          </Tarjeta>
        ))}
      </div>
      {(mensajes > 0 || abiertas > 0) && (
        <Aviso tipo="aviso">
          {mensajes > 0 && (
            <>
              <Link href="/admin/mensajes" className="font-semibold underline">
                {mensajes} {mensajes === 1 ? "mensaje" : "mensajes"} sin responder
              </Link>
              {abiertas > 0 && " · "}
            </>
          )}
          {abiertas > 0 && (
            <Link href="/admin/revisiones" className="font-semibold underline">
              {abiertas} {abiertas === 1 ? "expediente abierto" : "expedientes abiertos"}
            </Link>
          )}
        </Aviso>
      )}

      <nav className="flex flex-wrap gap-2" aria-label="Filtrar clientes">
        {FILTROS.map((f) => (
          <Link
            key={f.clave}
            href={f.clave === "todos" ? "/admin" : `/admin?ver=${f.clave}`}
            aria-current={filtro === f.clave ? "page" : undefined}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${filtro === f.clave ? "bg-menta text-verde" : "bg-white text-gris hover:text-tinta"}`}
          >
            {f.texto}
          </Link>
        ))}
      </nav>

      <Tarjeta className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-linea text-gris">
            <tr>
              <th className="px-4 py-3 font-medium">Profesional</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 text-right font-medium">Paga</th>
              <th className="px-4 py-3 font-medium">Último pago</th>
              <th className="px-4 py-3 text-right font-medium">Timbres del mes</th>
              <th className="px-4 py-3 text-right font-medium">Usuarios</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {lista.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-gris">
                  {clientes.length === 0 ? "Aún no hay profesionales registrados." : "No hay clientes en este estado."}
                </td>
              </tr>
            )}
            {lista.map((p) => {
              const e = ETIQUETA_ESTADO[p.estado.estado];
              return (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <Link href={`/admin/clientes/${p.id}`} className="font-medium text-verde hover:underline">
                      {p.nombre}
                    </Link>
                    <span className="block text-xs text-gris">
                      {profesionPorClave(p.profesion)?.nombre ?? p.profesion} · {p.email ?? "—"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
                    <span className="block text-xs text-gris">
                      {p.estado.estado === "PRUEBA" || p.estado.estado === "ACTIVA" ? `hasta el ${fechaCorta(new Date(p.estado.hasta.getTime() - 1))}` : `desde el ${fechaCorta(p.estado.vencio)}`}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">{pesos(p.monto)}</td>
                  <td className="px-4 py-3">{p.ultimoPago ? nombrePeriodo(p.ultimoPago) : "—"}</td>
                  <td className={`px-4 py-3 text-right ${p.timbres > PLAN.usoJusto ? "font-semibold text-error" : ""}`}>{p.timbres}</td>
                  <td className="px-4 py-3 text-right">{p.usuarios}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Tarjeta>

      <Tarjeta>
        <h2 className="font-semibold">Catálogo fiscal</h2>
        <p className="mt-1 text-sm text-gris">
          Edición vigente: {vigente?.edicion ?? "sin publicar"}.
          {m.compras > 0 &&
            ` Identificación desde compras: ${m.compras} facturas de compra · ${m.conceptos} renglones · ${m.serviciosGasto} servicios o gastos. De los artículos: ${pct(m.reutilizados)} reconocidos sin preguntar, ${pct(m.porLote)} confirmados por lote, ${pct(m.conPregunta)} con una pregunta y ${pct(m.aRevision)} a revisión. ${m.sinVerificar} compras sin verificar con el SAT.`}
        </p>
      </Tarjeta>
    </div>
  );
}
