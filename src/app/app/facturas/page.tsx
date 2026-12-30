import type { Metadata } from "next";
import { Aviso, BotonLink, Pestanas, Vacio } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { saldoDe } from "@/lib/fiscal/pagos";
import { puede } from "@/lib/permisos";
import type { Prisma } from "@/generated/prisma/client";
import { ESTADOS, FILTROS, filtrosDeLista, mesesRecientes, type Filtro } from "@/lib/facturacion/filtros-lista";
import { FiltrosFacturas } from "./filtros";
import { TablaFacturas } from "./tabla";

export const metadata: Metadata = { title: "Mis facturas" };

export default async function Facturas({ searchParams }: PageProps<"/app/facturas">) {
  const { usuario, profesional } = await requerirProfesional("facturar");
  const parametros = await searchParams;
  const { filtro, q, mes, base, where } = filtrosDeLista(profesional.id, parametros);
  const meses = mesesRecientes();
  const incluir = {
    paciente: { select: { nombre: true } },
    pagos: { where: { cancelado: null, uuidComplemento: { not: null } }, select: { monto: true, cancelado: true } },
  } satisfies Prisma.FacturaInclude;

  const [todas, porEstado, ppd] = await Promise.all([
    db.factura.findMany({ where, orderBy: { creado: "desc" }, take: 200, include: incluir }),
    db.factura.groupBy({ by: ["estado"], where: base, _count: true }),
    db.factura.findMany({ where: { ...base, ...ESTADOS.cobrar }, select: { total: true, pagos: incluir.pagos } }),
  ]);
  const cuenta = (e: string) => porEstado.find((g) => g.estado === e)?._count ?? 0;
  const cuentas: Record<Filtro, number> = {
    todas: porEstado.reduce((s, g) => s + g._count, 0),
    timbradas: cuenta("TIMBRADA"),
    pendientes: cuenta("BORRADOR"),
    cobrar: ppd.filter((f) => saldoDe(f.total, f.pagos).saldo > 0).length,
    publico: cuenta("VENTA_PUBLICO"),
    canceladas: cuenta("CANCELADA"),
  };

  const conSaldo = todas.map((f) => ({ ...f, saldo: f.metodoPago === "PPD" && f.estado === "TIMBRADA" ? saldoDe(f.total, f.pagos).saldo : 0 }));
  const facturas = filtro === "cobrar" ? conSaldo.filter((f) => f.saldo > 0) : conSaldo;
  const vigente = facturas.filter((f) => f.estado === "TIMBRADA").reduce((s, f) => s + Number(f.total), 0);
  const enlace = (clave: Filtro) => {
    const p = new URLSearchParams();
    if (clave !== "todas") p.set("ver", clave);
    if (q) p.set("q", q);
    if (mes) p.set("mes", mes);
    const s = p.toString();
    return s ? `/app/facturas?${s}` : "/app/facturas";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="font-marca text-[30px] leading-tight font-semibold tracking-[-0.05em] sm:text-[38px]">Mis facturas</h1>
          <p className="mt-1 text-[15px] text-gris">Consulta, comparte y descarga tus comprobantes.</p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto">
          <BotonLink href="/app/facturas/globales" variante="secundario" icono="Files">
            Facturas globales
          </BotonLink>
          <BotonLink href="/app/facturar" icono="Plus">
            Nueva factura
          </BotonLink>
        </div>
      </div>
      {parametros.descartada && <Aviso>Borrador descartado.</Aviso>}

      <section aria-label="Facturas" className="rounded-tarjeta border border-linea bg-white shadow-tarjeta">
        <div className="border-b border-linea-suave p-3 sm:p-4">
          <Pestanas
            etiqueta="Filtrar facturas"
            items={FILTROS.map((f) => ({ href: enlace(f.clave), texto: f.texto, activo: filtro === f.clave, cuenta: cuentas[f.clave] }))}
          />
        </div>
        <div className="p-4 sm:p-5">
          <FiltrosFacturas meses={meses} mesActual={meses[0][0]} puedeDescargar={puede(usuario.rol, "resumen")} />
        </div>
        {facturas.length === 0 ? (
          <Vacio icono={q ? "Search" : "Files"} titulo={q || mes ? "No encontramos facturas" : filtro === "todas" ? "Aún no tienes facturas" : "No hay facturas aquí"}>
            {q ? `Nada coincide con «${q}». Prueba con otro nombre, RFC o folio.` : filtro === "todas" && !mes ? "Cuando factures, aquí las verás con su estado." : "Prueba con otro filtro o con otro mes."}
          </Vacio>
        ) : (
          <>
            <div className="px-4 md:px-0">
              <TablaFacturas
                etiqueta="Facturas"
                facturas={facturas.map((f) => ({
                  id: f.id,
                  nombre: f.receptorNombre && f.estado !== "BORRADOR" ? f.receptorNombre : (f.paciente?.nombre ?? "Público en general"),
                  serie: f.serie,
                  folio: f.folio,
                  estado: f.estado,
                  fecha: f.timbrada ?? f.creado,
                  total: Number(f.total),
                  saldo: f.saldo,
                  cancelacionPendiente: Boolean(f.cancelacionSolicitada),
                  tieneUuid: Boolean(f.uuid),
                }))}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linea-suave px-5 py-4 text-sm">
              <span className="text-gris">
                {facturas.length} de {cuentas[filtro]} {cuentas[filtro] === 1 ? "factura" : "facturas"}
              </span>
              {vigente > 0 && (
                <span className="flex items-baseline gap-4">
                  <span className="text-gris">Total vigente</span>
                  <strong className="cifra font-marca text-lg tracking-[-0.03em] text-verde">{pesos(vigente)}</strong>
                </span>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
