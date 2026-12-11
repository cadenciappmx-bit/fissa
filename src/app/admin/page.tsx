import type { Metadata } from "next";
import { Tarjeta } from "@/components/ui";
import { requerirUsuario } from "@/lib/auth";
import { db } from "@/lib/db";
import { profesionPorClave } from "@/lib/profesiones";

export const metadata: Metadata = { title: "Administración" };

export default async function AdminInicio() {
  await requerirUsuario("administracion");
  const [profesionales, conceptos, reglas] = await Promise.all([
    db.profesional.findMany({
      orderBy: { creado: "desc" },
      take: 100,
      include: {
        usuarios: { where: { rol: "DUENO" }, select: { email: true }, take: 1 },
        _count: { select: { facturas: true } },
      },
    }),
    db.conceptoMaestro.count({ where: { activo: true } }),
    db.reglaFiscal.count({ where: { activa: true } }),
  ]);

  const cifras = [
    { t: "Profesionales", v: profesionales.length },
    { t: "Conceptos en el catálogo", v: conceptos },
    { t: "Reglas al facturar", v: reglas },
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
