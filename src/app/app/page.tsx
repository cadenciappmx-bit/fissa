import type { Metadata } from "next";
import { Aviso, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { ETIQUETA_IVA, ETIQUETA_TIPO, EXPLICACION_IVA } from "@/lib/fiscal/etiquetas";
import { profesionPorClave } from "@/lib/profesiones";

export const metadata: Metadata = { title: "Inicio" };

const PASOS_ALTA = [
  "Elige tu profesión y revisa cómo facturas",
  "Agrega tus consultorios por código postal",
  "Captura tus datos fiscales y sube tus sellos digitales",
];

export default async function InicioApp({ searchParams }: PageProps<"/app">) {
  const { usuario, profesional } = await requerirProfesional();
  const sinPermiso = (await searchParams)["sin-permiso"];
  const profesion = profesionPorClave(profesional.profesion);
  const conceptos = await db.concepto.findMany({
    where: { profesionalId: profesional.id, activo: true },
    orderBy: { orden: "asc" },
    include: { maestro: { select: { confianza: true, nota: true } } },
  });
  const nombreCorto = usuario.nombre.split(" ")[0];

  return (
    <div className="space-y-6">
      {sinPermiso && <Aviso tipo="aviso">Tu usuario no tiene permiso para entrar a esa sección.</Aviso>}
      <div>
        <h1 className="text-2xl font-semibold">Hola, {nombreCorto}</h1>
        <p className="text-gris">{profesion?.nombre ?? profesional.profesion} · así facturas con fissa.</p>
      </div>

      <Tarjeta>
        <h2 className="text-lg font-semibold">Antes de tu primera factura</h2>
        <ol className="mt-3 space-y-2">
          {PASOS_ALTA.map((paso, i) => {
            const hecho = profesional.pasoAlta > i + 1;
            return (
              <li key={paso} className="flex items-center gap-3 text-sm">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    hecho ? "bg-verde text-white" : "bg-hueso text-gris"
                  }`}
                >
                  {hecho ? "✓" : i + 1}
                </span>
                <span className={hecho ? "text-gris line-through" : ""}>{paso}</span>
              </li>
            );
          })}
        </ol>
      </Tarjeta>

      <Tarjeta>
        <h2 className="text-lg font-semibold">Tu catálogo precargado</h2>
        <p className="mt-1 text-sm text-gris">
          Viene del catálogo fiscal de fissa para {profesion?.nombre.toLowerCase() ?? "tu profesión"}. Los precios los
          ajustas en el siguiente paso.
        </p>
        {conceptos.length === 0 ? (
          <p className="mt-4 text-sm text-gris">Aún no hay conceptos para tu profesión.</p>
        ) : (
          <ul className="mt-4 divide-y divide-linea">
            {conceptos.map((c) => (
              <li key={c.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{c.nombre}</p>
                    <p className="text-sm text-gris">
                      {ETIQUETA_TIPO[c.tipo]} · {EXPLICACION_IVA[c.iva]}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {c.maestro?.confianza === "POR_VERIFICAR" && <Etiqueta tono="ambar">Por verificar</Etiqueta>}
                    <Etiqueta tono="verde">IVA {ETIQUETA_IVA[c.iva]}</Etiqueta>
                  </div>
                </div>
                {c.maestro?.confianza === "POR_VERIFICAR" && c.maestro.nota && (
                  <p className="mt-2 rounded-lg bg-ambar-claro px-3 py-2 text-sm">{c.maestro.nota}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
    </div>
  );
}
