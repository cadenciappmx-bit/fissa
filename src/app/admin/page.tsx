import type { Metadata } from "next";
import { Tarjeta } from "@/components/ui";
import { requerirUsuario } from "@/lib/auth";
import { edicionVigente } from "@/lib/catalogo/base";
import { metricas } from "@/lib/compras/servicio";
import { db } from "@/lib/db";
import { profesionPorClave } from "@/lib/profesiones";

export const metadata: Metadata = { title: "Administración" };

export default async function AdminInicio() {
  await requerirUsuario("administracion");
  const [profesionales, vigente, abiertas, m] = await Promise.all([
    db.profesional.findMany({
      orderBy: { creado: "desc" },
      take: 100,
      include: {
        usuarios: { where: { rol: "DUENO" }, select: { email: true }, take: 1 },
        _count: { select: { facturas: true } },
      },
    }),
    edicionVigente(db),
    db.solicitudRevision.count({ where: { estado: "ABIERTA" } }),
    metricas(db),
  ]);
  const identificados = m.reutilizados + m.porLote + m.conPregunta + m.aRevision;
  const pct = (n: number) => (identificados ? `${Math.round((n / identificados) * 100)}%` : "—");

  const cifras = [
    { t: "Profesionales", v: profesionales.length },
    { t: "Catálogo vigente", v: vigente?.edicion ?? "Sin publicar" },
    { t: "Expedientes abiertos", v: abiertas },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Clientes</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        {cifras.map((c) => (
          <Tarjeta key={c.t}>
            <p className="text-sm text-gris">{c.t}</p>
            <p className="font-marca text-3xl font-semibold">{c.v}</p>
          </Tarjeta>
        ))}
      </div>
      {m.compras > 0 && (
        <Tarjeta>
          <h2 className="font-semibold">Identificación desde compras</h2>
          <p className="mt-1 text-sm text-gris">
            {m.compras} facturas de compra · {m.conceptos} renglones · {m.serviciosGasto} servicios o gastos. De los artículos: {pct(m.reutilizados)} reconocidos sin preguntar,{" "}
            {pct(m.porLote)} confirmados por lote, {pct(m.conPregunta)} con una pregunta y {pct(m.aRevision)} a revisión. {m.sinVerificar} compras sin verificar con el SAT.
          </p>
        </Tarjeta>
      )}
      <Tarjeta className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-linea text-gris">
            <tr>
              <th className="px-4 py-3 font-medium">Profesional</th>
              <th className="px-4 py-3 font-medium">Profesión</th>
              <th className="px-4 py-3 font-medium">Correo</th>
              <th className="px-4 py-3 font-medium">Alta</th>
              <th className="px-4 py-3 text-right font-medium">Facturas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {profesionales.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gris">
                  Aún no hay profesionales registrados.
                </td>
              </tr>
            )}
            {profesionales.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-medium">{p.nombre}</td>
                <td className="px-4 py-3">{profesionPorClave(p.profesion)?.nombre ?? p.profesion}</td>
                <td className="px-4 py-3">{p.usuarios[0]?.email ?? "—"}</td>
                <td className="px-4 py-3">{p.creado.toLocaleDateString("es-MX")}</td>
                <td className="px-4 py-3 text-right">{p._count.facturas}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Tarjeta>
    </div>
  );
}
