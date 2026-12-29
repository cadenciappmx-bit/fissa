import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { GraficaMeses } from "@/components/grafica-meses";
import { Icono, type NombreIcono } from "@/components/sistema/iconos";
import { SelectorPeriodo } from "@/components/sistema/selector-periodo";
import { TarjetaDato } from "@/components/sistema/tarjeta-dato";
import { Aviso, BotonLink, Tarjeta, TituloSeccion, Vacio } from "@/components/ui";
import ilustracionPodologia from "@/components/sistema/podologia.webp";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { generarGlobalesPendientes } from "@/lib/facturacion/global";
import { cambioPorcentual, datosDelTablero, ultimosMeses } from "@/lib/tablero";
import { pacientesConDeducibles, resumenDelMes } from "@/lib/resumen/datos";
import { anioPorOmision, temporadaDeDeclaracion } from "@/lib/resumen/deducibles";
import { nombreCorto as primerNombre } from "@/lib/iniciales";
import { saldoDe } from "@/lib/fiscal/pagos";
import { TablaFacturas } from "./facturas/tabla";

export const metadata: Metadata = { title: "Inicio" };

const PASOS_ALTA = [
  { texto: "Revisa tu catálogo y pon tus precios", href: "/app/alta/profesion" },
  { texto: "Agrega tus consultorios por código postal", href: "/app/alta/consultorios" },
  { texto: "Captura tus datos fiscales y sube tus sellos digitales", href: "/app/alta/datos-fiscales" },
] as const;

const DIA = 86_400_000;

function enDias(dias: number): Date {
  return new Date(Date.now() + dias * DIA);
}

function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

type Pendiente = { texto: string; href: string; tono: "ambar" | "gris" };

const PERIODOS = [
  { valor: 3, texto: "Últimos 3 meses" },
  { valor: 6, texto: "Últimos 6 meses" },
  { valor: 12, texto: "Últimos 12 meses" },
];

export default async function InicioApp({ searchParams }: PageProps<"/app">) {
  const { usuario, profesional: sesion } = await requerirProfesional();
  const parametros = await searchParams;
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: sesion.id } });
  const altaLista = profesional.pasoAlta > 3;
  const puedeConfigurar = puede(usuario.rol, "configuracion");
  const puedeFacturar = puede(usuario.rol, "facturar");
  const veDinero = puede(usuario.rol, "resumen");
  const periodo = PERIODOS.find((p) => String(p.valor) === parametros.periodo)?.valor ?? 6;
  const [mesActual] = ultimosMeses(new Date(), 1);

  return (
    <div className="space-y-6">
      {parametros.bienvenida && <Aviso tipo="info" titulo="Ya estás dentro">Te damos la bienvenida a la cuenta de {profesional.nombre}. En Ayuda encuentras cómo hacer cada cosa.</Aviso>}
      {parametros["sin-permiso"] && <Aviso tipo="aviso">Tu usuario no tiene permiso para entrar a esa sección.</Aviso>}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="flex items-center gap-2 font-marca text-[30px] leading-tight font-semibold tracking-[-0.05em] sm:text-[38px]">
            Hola, {primerNombre(usuario.nombre)}
            <Icono nombre="Sparkles" className="size-7 text-verde" trazo={1.5} />
          </h1>
          <p className="mt-1 text-[15px] text-gris">Este es el resumen de tu consultorio.</p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto">
          {veDinero ? (
            <BotonLink href="/app/resumen" variante="secundario" icono="CalendarDays" className="capitalize">
              {mesActual.largo} {mesActual.anio}
            </BotonLink>
          ) : (
            <span className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-linea bg-white px-4 text-sm font-semibold capitalize shadow-tarjeta">
              <Icono nombre="CalendarDays" className="size-[18px]" />
              {mesActual.largo} {mesActual.anio}
            </span>
          )}
          {altaLista && puedeFacturar && (
            <BotonLink href="/app/facturar" icono="Plus">
              Nueva factura
            </BotonLink>
          )}
        </div>
      </div>

      {parametros.alta === "lista" && (
        <Aviso tipo="info" titulo="Tu cuenta está lista para facturar">
          Tus datos fiscales y tu sello digital quedaron guardados.
        </Aviso>
      )}

      {!altaLista ? (
        <Tarjeta>
          <TituloSeccion>Antes de tu primera factura</TituloSeccion>
          <ol className="mt-4 space-y-3">
            {PASOS_ALTA.map((paso, i) => {
              const hecho = profesional.pasoAlta > i + 1;
              return (
                <li key={paso.href} className="flex items-center gap-3 text-[15px]">
                  <span
                    className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${hecho ? "bg-verde text-white" : "bg-hueso text-gris ring-1 ring-linea"}`}
                  >
                    {hecho ? <Icono nombre="Check" className="size-4" trazo={2.5} /> : i + 1}
                  </span>
                  <span className={hecho ? "text-gris line-through" : ""}>{paso.texto}</span>
                </li>
              );
            })}
          </ol>
          {puedeConfigurar ? (
            <BotonLink href={PASOS_ALTA[profesional.pasoAlta - 1]?.href ?? "/app/alta"} className="mt-5" icono="ArrowRight">
              {profesional.pasoAlta === 1 ? "Empezar" : "Continuar"}
            </BotonLink>
          ) : (
            <p className="mt-4 text-sm text-gris">La dueña o el dueño de la cuenta tiene que terminar estos pasos.</p>
          )}
        </Tarjeta>
      ) : (
        <Tablero
          profesionalId={profesional.id}
          profesion={profesional.profesion}
          regimen={profesional.regimenFiscal}
          sellosVencen={profesional.sellosVencen}
          veDinero={veDinero}
          puedeConfigurar={puedeConfigurar}
          puedeFacturar={puedeFacturar}
          puedePacientes={puede(usuario.rol, "pacientes")}
          periodo={periodo}
        />
      )}
    </div>
  );
}

async function Tablero({
  profesionalId,
  profesion,
  regimen,
  sellosVencen,
  veDinero,
  puedeConfigurar,
  puedeFacturar,
  puedePacientes,
  periodo,
}: {
  profesionalId: string;
  profesion: string;
  regimen: string | null;
  sellosVencen: Date | null;
  veDinero: boolean;
  puedeConfigurar: boolean;
  puedeFacturar: boolean;
  puedePacientes: boolean;
  periodo: number;
}) {
  // Por si el cron no ha corrido: las globales de periodos cerrados se timbran al abrir el tablero.
  await generarGlobalesPendientes({ profesionalId });
  const [t, esperandoDatos, conError, linksPorVencer, ultimas, globalesConError, cancelacionesPendientes] = await Promise.all([
    datosDelTablero(profesionalId, new Date(), periodo),
    db.factura.count({ where: { profesionalId, estado: "BORRADOR", error: null } }),
    db.factura.count({ where: { profesionalId, estado: "BORRADOR", error: { not: null } } }),
    db.linkPaciente.count({ where: { profesionalId, estado: "PENDIENTE", vence: { gt: new Date(), lt: enDias(2) } } }),
    db.factura.findMany({
      where: { profesionalId },
      orderBy: { creado: "desc" },
      take: 5,
      include: {
        paciente: { select: { nombre: true } },
        pagos: { where: { cancelado: null, uuidComplemento: { not: null } }, select: { monto: true, cancelado: true } },
      },
    }),
    db.facturaGlobal.count({ where: { profesionalId, estado: "ABIERTA", error: { not: null } } }),
    db.factura.count({ where: { profesionalId, estado: "TIMBRADA", cancelacionSolicitada: { not: null } } }),
  ]);
  const mes = t.meses[t.meses.length - 1];
  const ahora = new Date();
  const [resumen, deducibles] = await Promise.all([
    veDinero ? resumenDelMes(db, profesionalId, mes.anio, mes.mes + 1, regimen) : null,
    temporadaDeDeclaracion(ahora) ? pacientesConDeducibles(db, profesionalId, anioPorOmision(ahora)) : [],
  ]);
  const sinMandar = deducibles.filter((p) => !p.envio?.correoEnviado).length;
  const pasado = t.meses[t.meses.length - 2];
  const cambio = cambioPorcentual(t.mes.facturado, t.mesPasado.mismoCorte);

  const pendientes: Pendiente[] = [];
  if (conError > 0)
    pendientes.push({ texto: `${plural(conError, "factura no se pudo", "facturas no se pudieron")} timbrar: revísalas`, href: "/app/facturas?ver=pendientes", tono: "ambar" });
  if (globalesConError > 0)
    pendientes.push({ texto: `${plural(globalesConError, "factura global no se pudo", "facturas globales no se pudieron")} timbrar: revísala`, href: "/app/facturas/globales", tono: "ambar" });
  if (cancelacionesPendientes > 0)
    pendientes.push({
      texto: `${plural(cancelacionesPendientes, "cancelación espera", "cancelaciones esperan")} que el paciente la acepte`,
      href: "/app/facturas?ver=timbradas",
      tono: "gris",
    });
  if (esperandoDatos > 0)
    pendientes.push({ texto: `${plural(esperandoDatos, "factura espera", "facturas esperan")} los datos del paciente`, href: "/app/facturas?ver=pendientes", tono: "gris" });
  if (linksPorVencer > 0)
    pendientes.push({ texto: `${plural(linksPorVencer, "link para datos vence", "links para datos vencen")} en menos de 2 días`, href: "/app/pacientes", tono: "ambar" });
  if (t.mes.ventasPublico > 0)
    pendientes.push({
      texto: `${plural(t.mes.ventasPublico, "venta al público espera", "ventas al público esperan")} su factura global${veDinero ? ` (${pesos(t.mes.montoVentasPublico)})` : ""}`,
      href: "/app/facturas/globales",
      tono: "gris",
    });
  if (sinMandar > 0)
    pendientes.push({
      texto: `Tus pacientes declaran en abril: ${plural(sinMandar, "paciente espera", "pacientes esperan")} su lista de deducibles de ${anioPorOmision(ahora)}`,
      href: `/app/deducibles?anio=${anioPorOmision(ahora)}`,
      tono: "ambar",
    });
  if (sellosVencen && sellosVencen < enDias(45))
    pendientes.push({
      texto: sellosVencen < new Date() ? "Tus sellos digitales vencieron: sin ellos no se puede timbrar" : `Tus sellos digitales vencen el ${fechaCorta(sellosVencen)}: tramita unos nuevos en el SAT`,
      href: puedeConfigurar ? "/app/alta/datos-fiscales" : "/app",
      tono: "ambar",
    });

  const claveMes = `${mes.anio}-${String(mes.mes + 1).padStart(2, "0")}`;
  const accesos: { texto: string; href: string; icono: NombreIcono; descarga?: boolean }[] = [
    ...(puedePacientes
      ? [
          { texto: "Agregar paciente", href: "/app/pacientes/nuevo?modo=captura", icono: "UserPlus" as const },
          { texto: "Pedir datos fiscales", href: "/app/pacientes/nuevo?modo=link", icono: "Link2" as const },
        ]
      : []),
    ...(puedeFacturar ? [{ texto: "Registrar ventas al público", href: "/app/facturas/globales/capturar", icono: "ShoppingBag" as const }] : []),
    ...(veDinero ? [{ texto: "Descargar mes", href: `/app/facturas/descargar?mes=${claveMes}`, icono: "FolderDown" as const, descarga: true }] : []),
  ];

  return (
    <>
      <section aria-label={`Números de ${mes.largo}`} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {veDinero ? (
          <>
            <TarjetaDato
              tono="destacada"
              icono="Wallet"
              etiqueta={`Facturado en ${mes.largo}`}
              valor={pesos(t.mes.facturado)}
              href="/app/facturas?ver=timbradas"
              nota={
                <span title={cambio === null ? `En ${pasado.largo}: ${pesos(t.mesPasado.facturado)}` : `Contra ${pasado.largo} al mismo día`}>
                  {plural(t.mes.facturas, "factura vigente", "facturas vigentes")}
                  {cambio !== null && (
                    <span className="ml-1.5 hidden rounded-full bg-white/15 px-1.5 py-0.5 text-xs font-semibold sm:inline">
                      {cambio >= 0 ? "▲" : "▼"} {Math.abs(cambio)}%
                    </span>
                  )}
                </span>
              }
            />
            <TarjetaDato
              tono="menta"
              icono="PiggyBank"
              etiqueta="Para apartar"
              valor={pesos(resumen?.apartar ?? 0)}
              href="/app/resumen"
              nota={resumen?.regimen ? "Estimado de ISR e IVA" : "Falta tu régimen"}
            />
            <TarjetaDato icono="ReceiptText" etiqueta="IVA que cobraste" valor={pesos(t.mes.iva)} href="/app/resumen" nota="Ver desglose" />
            <TarjetaDato
              icono="Clock3"
              etiqueta="Por cobrar"
              valor={pesos(t.porCobrar.monto)}
              href="/app/facturas?ver=cobrar"
              nota={t.porCobrar.facturas ? plural(t.porCobrar.facturas, "factura con pago pendiente", "facturas con pago pendiente") : "Todo al día"}
              notaApagada={!t.porCobrar.facturas}
            />
          </>
        ) : (
          <>
            <TarjetaDato tono="destacada" icono="Files" etiqueta={`Facturas en ${mes.largo}`} valor={String(t.mes.facturas)} nota={`En ${pasado.largo}: ${t.mesPasado.facturas}`} notaApagada />
            <TarjetaDato tono="menta" icono="ShoppingBag" etiqueta="Ventas al público" valor={String(t.mes.ventasPublico)} nota="Esperan la factura global" notaApagada />
          </>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.62fr)]">
        {veDinero && (
          <Tarjeta>
            <GraficaMeses
              titulo={`Lo que has facturado, últimos ${t.meses.length} meses`}
              accion={<SelectorPeriodo valor={periodo} opciones={PERIODOS} />}
              datos={t.meses.map((m) => ({ clave: `${m.anio}-${m.mes}`, corto: m.corto, largo: `${m.largo} ${m.anio}`, valor: m.facturado, facturas: m.facturas }))}
            />
          </Tarjeta>
        )}
        <div className={`grid content-start gap-4 ${veDinero ? "" : "lg:col-span-2 lg:grid-cols-2"}`}>
          {accesos.length > 0 && (
            <Tarjeta className="!py-4">
              <TituloSeccion>Accesos rápidos</TituloSeccion>
              <ul className="mt-2 divide-y divide-linea-suave">
                {accesos.map((a) => {
                  const clase = "flex min-h-12 items-center gap-3 rounded-lg text-[15px] hover:text-verde";
                  const dentro = (
                    <>
                      <Icono nombre={a.icono} className="size-5 text-verde" />
                      <span className="flex-1">{a.texto}</span>
                      <Icono nombre="ChevronRight" className="size-4 text-gris" />
                    </>
                  );
                  return (
                    <li key={a.href}>
                      {a.descarga ? (
                        <a href={a.href} className={clase}>
                          {dentro}
                        </a>
                      ) : (
                        <Link href={a.href} className={clase}>
                          {dentro}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Tarjeta>
          )}
          <section aria-labelledby="titulo-pendientes" className={`rounded-tarjeta border p-5 shadow-tarjeta sm:p-6 ${pendientes.length ? "border-linea bg-white" : "relative overflow-hidden border-[#cfe7dd] bg-menta"}`}>
            {pendientes.length === 0 ? (
              <div className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <h2 id="titulo-pendientes" className="sr-only">
                    Pendientes
                  </h2>
                  <p className="flex items-center gap-2 font-marca text-lg font-semibold tracking-[-0.035em] text-verde">
                    <Icono nombre="CircleCheck" className="size-5" />
                    Todo al día
                  </p>
                  <p className="mt-1.5 text-[15px] text-gris">Sin tareas pendientes. Nada espera por ti.</p>
                </div>
                {profesion === "POD" && <Image src={ilustracionPodologia} alt="" width={120} height={100} className="-my-3 h-[100px] w-auto shrink-0" />}
              </div>
            ) : (
              <>
                <TituloSeccion id="titulo-pendientes">Pendientes</TituloSeccion>
                <ul className="mt-3 space-y-2">
                  {pendientes.map((p) => (
                    <li key={p.texto}>
                      <Link
                        href={p.href}
                        className={`flex min-h-11 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm hover:shadow-realce ${p.tono === "ambar" ? "border-ambar/60 bg-ambar-claro" : "border-linea bg-hueso/60 hover:border-verde/40"}`}
                      >
                        <Icono nombre={p.tono === "ambar" ? "TriangleAlert" : "Clock3"} className={`size-[18px] ${p.tono === "ambar" ? "text-[#9a6a00]" : "text-verde"}`} />
                        <span className="flex-1">{p.texto}</span>
                        <Icono nombre="ChevronRight" className="size-4 text-gris" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
      </div>

      <section aria-labelledby="titulo-ultimas" className="rounded-tarjeta border border-linea bg-white shadow-tarjeta">
        <div className="px-5 pt-5 pb-3 sm:px-6">
          <TituloSeccion
            id="titulo-ultimas"
            accion={
              <Link href="/app/facturas" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-verde hover:underline">
                Ver todas <Icono nombre="ArrowRight" className="size-4" />
              </Link>
            }
          >
            Últimas facturas
          </TituloSeccion>
        </div>
        {ultimas.length === 0 ? (
          <Vacio
            titulo="Aún no has facturado"
            accion={
              puedeFacturar ? (
                <BotonLink href="/app/facturar" icono="Plus">
                  Hacer mi primera factura
                </BotonLink>
              ) : undefined
            }
          >
            Tu primera factura sale en dos clics desde «Nueva factura».
          </Vacio>
        ) : (
          <div className="px-5 pb-2 md:px-0">
            <TablaFacturas
              etiqueta="Últimas facturas"
              facturas={ultimas.map((f) => ({
                id: f.id,
                nombre: f.receptorNombre && f.estado !== "BORRADOR" ? f.receptorNombre : (f.paciente?.nombre ?? "Público en general"),
                serie: f.serie,
                folio: f.folio,
                estado: f.estado,
                fecha: f.timbrada ?? f.creado,
                total: Number(f.total),
                saldo: f.metodoPago === "PPD" && f.estado === "TIMBRADA" ? saldoDe(f.total, f.pagos).saldo : 0,
                cancelacionPendiente: Boolean(f.cancelacionSolicitada),
                tieneUuid: Boolean(f.uuid),
              }))}
            />
          </div>
        )}
      </section>
    </>
  );
}
