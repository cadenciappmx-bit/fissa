import type { Metadata } from "next";
import { Aviso, BotonLink, Etiqueta, Tarjeta } from "@/components/ui";
import { pesos } from "@/lib/dinero";
import { puede } from "@/lib/permisos";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { ETIQUETA_IVA, ETIQUETA_TIPO, EXPLICACION_IVA } from "@/lib/fiscal/etiquetas";
import { profesionPorClave } from "@/lib/profesiones";

export const metadata: Metadata = { title: "Inicio" };

const PASOS_ALTA = [
  { texto: "Revisa tu catálogo y pon tus precios", href: "/app/alta/profesion" },
  { texto: "Agrega tus consultorios por código postal", href: "/app/alta/consultorios" },
  { texto: "Captura tus datos fiscales y sube tus sellos digitales", href: "/app/alta/datos-fiscales" },
] as const;

export default async function InicioApp({ searchParams }: PageProps<"/app">) {
  const { usuario, profesional } = await requerirProfesional();
  const parametros = await searchParams;
  const sinPermiso = parametros["sin-permiso"];
  const altaLista = profesional.pasoAlta > 3;
  const puedeConfigurar = puede(usuario.rol, "configuracion");
  const profesion = profesionPorClave(profesional.profesion);
  const conceptos = await db.concepto.findMany({
    where: { profesionalId: profesional.id, activo: true },
    orderBy: { orden: "asc" },
    include: { maestro: { select: { confianza: true, nota: true } } },
  });
  const nombreCorto = usuario.nombre.split(" ")[0];
  const inicioMes = new Date();
  inicioMes.setUTCDate(1);
  inicioMes.setUTCHours(6, 0, 0, 0); // medianoche en el centro de México
  const [timbradas, pendientes, ventas] = altaLista
    ? await Promise.all([
        db.factura.count({ where: { profesionalId: profesional.id, estado: "TIMBRADA", timbrada: { gte: inicioMes } } }),
        db.factura.count({ where: { profesionalId: profesional.id, estado: "BORRADOR" } }),
        db.factura.count({ where: { profesionalId: profesional.id, estado: "VENTA_PUBLICO", creado: { gte: inicioMes } } }),
      ])
    : [0, 0, 0];
  const resumen = { timbradas, pendientes, ventas };

  return (
    <div className="space-y-6">
      {sinPermiso && <Aviso tipo="aviso">Tu usuario no tiene permiso para entrar a esa sección.</Aviso>}
      <div>
        <h1 className="text-2xl font-semibold">Hola, {nombreCorto}</h1>
        <p className="text-gris">{profesion?.nombre ?? profesional.profesion} · así facturas con fissa.</p>
      </div>

      {parametros.alta === "lista" && (
        <Aviso tipo="info" titulo="Tu cuenta está lista para facturar">
          Tus datos fiscales y tu sello digital quedaron guardados.
        </Aviso>
      )}

      {!altaLista && (
        <Tarjeta>
          <h2 className="text-lg font-semibold">Antes de tu primera factura</h2>
          <ol className="mt-3 space-y-2">
            {PASOS_ALTA.map((paso, i) => {
              const hecho = profesional.pasoAlta > i + 1;
              return (
                <li key={paso.href} className="flex items-center gap-3 text-sm">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      hecho ? "bg-verde text-white" : "bg-hueso text-gris"
                    }`}
                  >
                    {hecho ? "✓" : i + 1}
                  </span>
                  <span className={hecho ? "text-gris line-through" : ""}>{paso.texto}</span>
                </li>
              );
            })}
          </ol>
          {puedeConfigurar ? (
            <BotonLink href={PASOS_ALTA[profesional.pasoAlta - 1]?.href ?? "/app/alta"} className="mt-4">
              {profesional.pasoAlta === 1 ? "Empezar" : "Continuar"}
            </BotonLink>
          ) : (
            <p className="mt-4 text-sm text-gris">La dueña o el dueño de la cuenta tiene que terminar estos pasos.</p>
          )}
        </Tarjeta>
      )}

      {altaLista && puede(usuario.rol, "facturar") && (
        <Tarjeta className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Factura tu consulta en dos clics</h2>
            <p className="text-sm text-gris">
              Este mes: {resumen.timbradas} {resumen.timbradas === 1 ? "factura timbrada" : "facturas timbradas"}
              {resumen.pendientes > 0 && ` · ${resumen.pendientes} esperando datos del paciente`}
              {resumen.ventas > 0 && ` · ${resumen.ventas} ${resumen.ventas === 1 ? "venta" : "ventas"} al público`}
            </p>
          </div>
          <div className="flex gap-2">
            <BotonLink href="/app/facturas" variante="secundario">
              Ver facturas
            </BotonLink>
            <BotonLink href="/app/facturar">Facturar</BotonLink>
          </div>
        </Tarjeta>
      )}

      <Tarjeta>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Tu catálogo</h2>
            <p className="mt-1 text-sm text-gris">
              Viene del catálogo fiscal de fissa para {profesion?.nombre.toLowerCase() ?? "tu profesión"}.
            </p>
          </div>
          {altaLista && puedeConfigurar && (
            <BotonLink href="/app/catalogo" variante="secundario">
              Editar catálogo
            </BotonLink>
          )}
        </div>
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
                    {Number(c.precio) > 0 && <span className="text-sm font-medium">{pesos(c.precio)}</span>}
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
