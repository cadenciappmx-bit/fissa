import type { Metadata } from "next";
import Link from "next/link";
import { GraficaMeses } from "@/components/grafica-meses";
import { Aviso, BotonLink, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import { puede } from "@/lib/permisos";
import { profesionPorClave } from "@/lib/profesiones";
import { generarGlobalesPendientes } from "@/lib/facturacion/global";
import { cambioPorcentual, datosDelTablero, ultimosMeses } from "@/lib/tablero";
import { pacientesConDeducibles, resumenDelMes } from "@/lib/resumen/datos";
import { anioPorOmision, temporadaDeDeclaracion } from "@/lib/resumen/deducibles";
import { ESTADO_FACTURA, folioDe } from "./facturas/etiquetas";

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

export default async function InicioApp({ searchParams }: PageProps<"/app">) {
  const { usuario, profesional: sesion } = await requerirProfesional();
  const parametros = await searchParams;
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: sesion.id } });
  const altaLista = profesional.pasoAlta > 3;
  const puedeConfigurar = puede(usuario.rol, "configuracion");
  const puedeFacturar = puede(usuario.rol, "facturar");
  const veDinero = puede(usuario.rol, "resumen");
  const profesion = profesionPorClave(profesional.profesion);
  const nombreCorto = usuario.nombre.split(" ")[0];
  const [mesActual] = ultimosMeses(new Date(), 1);

  return (
    <div className="space-y-6">
      {parametros.bienvenida && <Aviso tipo="info" titulo="Ya estás dentro">Te damos la bienvenida a la cuenta de {profesional.nombre}. En Ayuda encuentras cómo hacer cada cosa.</Aviso>}
      {parametros["sin-permiso"] && <Aviso tipo="aviso">Tu usuario no tiene permiso para entrar a esa sección.</Aviso>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Hola, {nombreCorto}</h1>
          <p className="text-gris">
            {profesion?.nombre ?? profesional.profesion} · <span className="capitalize">{mesActual.largo}</span> {mesActual.anio}
          </p>
        </div>
        {altaLista && puedeFacturar && (
          <BotonLink href="/app/facturar" className="px-6 py-3 text-base">
            Facturar
          </BotonLink>
        )}
      </div>

      {parametros.alta === "lista" && (
        <Aviso tipo="info" titulo="Tu cuenta está lista para facturar">
          Tus datos fiscales y tu sello digital quedaron guardados.
        </Aviso>
      )}

      {!altaLista ? (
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
      ) : (
        <Tablero
          profesionalId={profesional.id}
          regimen={profesional.regimenFiscal}
          sellosVencen={profesional.sellosVencen}
          veDinero={veDinero}
          puedeConfigurar={puedeConfigurar}
        />
      )}
    </div>
  );
}

async function Tablero({
  profesionalId,
  regimen,
  sellosVencen,
  veDinero,
  puedeConfigurar,
}: {
  profesionalId: string;
  regimen: string | null;
  sellosVencen: Date | null;
  veDinero: boolean;
  puedeConfigurar: boolean;
}) {
  // Por si el cron no ha corrido: las globales de periodos cerrados se timbran al abrir el tablero.
  await generarGlobalesPendientes({ profesionalId });
  const [t, esperandoDatos, conError, linksPorVencer, ultimas, globalesConError, cancelacionesPendientes] = await Promise.all([
    datosDelTablero(profesionalId),
    db.factura.count({ where: { profesionalId, estado: "BORRADOR", error: null } }),
    db.factura.count({ where: { profesionalId, estado: "BORRADOR", error: { not: null } } }),
    db.linkPaciente.count({ where: { profesionalId, estado: "PENDIENTE", vence: { gt: new Date(), lt: enDias(2) } } }),
    db.factura.findMany({
      where: { profesionalId },
      orderBy: { creado: "desc" },
      take: 5,
      include: { paciente: { select: { nombre: true } } },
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

  return (
    <>
      <section aria-label={`Números de ${mes.largo}`} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {veDinero ? (
          <>
            <Dato
              etiqueta={`Facturado en ${mes.largo}`}
              valor={pesos(t.mes.facturado)}
              nota={
                cambio === null
                  ? `En ${pasado.largo}: ${pesos(t.mesPasado.facturado)}`
                  : `${cambio >= 0 ? "▲" : "▼"} ${Math.abs(cambio)}% contra ${pasado.largo} al mismo día`
              }
              tonoNota={cambio === null ? "gris" : cambio >= 0 ? "verde" : "gris"}
            />
            <Dato
              etiqueta="Para apartar"
              valor={pesos(resumen?.apartar ?? 0)}
              href="/app/resumen"
              nota={resumen?.regimen ? "Estimado de ISR e IVA · ver resumen" : "Falta tu régimen · ver resumen"}
            />
            <Dato etiqueta="IVA que cobraste" valor={pesos(t.mes.iva)} nota={`${plural(t.mes.facturas, "factura timbrada", "facturas timbradas")} · lo declaras el mes que entra`} />
            <Dato
              etiqueta="Por cobrar"
              valor={pesos(t.porCobrar.monto)}
              href="/app/facturas?ver=cobrar"
              nota={t.porCobrar.facturas ? plural(t.porCobrar.facturas, "factura con pago pendiente", "facturas con pago pendiente") : "Nada pendiente"}
            />
          </>
        ) : (
          <>
            <Dato etiqueta={`Facturas en ${mes.largo}`} valor={String(t.mes.facturas)} nota={`${pasado.largo}: ${t.mesPasado.facturas}`} />
            <Dato etiqueta="Ventas al público" valor={String(t.mes.ventasPublico)} nota="Esperan la factura global" />
          </>
        )}
      </section>

      <div className={`grid gap-4 ${veDinero ? "lg:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}>
        {veDinero && (
          <Tarjeta>
            <GraficaMeses
              titulo="Lo que has facturado, últimos 6 meses"
              datos={t.meses.map((m) => ({ clave: `${m.anio}-${m.mes}`, corto: m.corto, largo: `${m.largo} ${m.anio}`, valor: m.facturado, facturas: m.facturas }))}
            />
          </Tarjeta>
        )}
        <Tarjeta className="space-y-3">
          <h2 className="font-semibold">Pendientes</h2>
          {pendientes.length === 0 ? (
            <p className="text-sm text-gris">Todo al día. Nada espera por ti.</p>
          ) : (
            <ul className="space-y-2">
              {pendientes.map((p) => (
                <li key={p.texto}>
                  <Link
                    href={p.href}
                    className={`block rounded-xl border px-3 py-2.5 text-sm hover:border-verde ${p.tono === "ambar" ? "border-ambar bg-ambar-claro" : "border-linea bg-hueso"}`}
                  >
                    {p.texto} <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>

      <Tarjeta className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Últimas facturas</h2>
          <Link href="/app/facturas" className="text-sm font-semibold text-verde hover:underline">
            Ver todas
          </Link>
        </div>
        {ultimas.length === 0 ? (
          <p className="text-sm text-gris">Aún no has facturado. Tu primera factura sale en dos clics desde «Facturar».</p>
        ) : (
          <ul className="divide-y divide-linea">
            {ultimas.map((f) => {
              const e = ESTADO_FACTURA[f.estado];
              return (
                <li key={f.id}>
                  <Link href={`/app/facturas/${f.id}`} className="-mx-2 flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2.5 hover:bg-hueso">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {f.receptorNombre && f.estado !== "BORRADOR" ? f.receptorNombre : (f.paciente?.nombre ?? "Público en general")}
                      </span>
                      <span className="block text-xs text-gris">
                        {folioDe(f)} · {fechaCorta(f.timbrada ?? f.creado)}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
                      <span className="text-sm font-semibold tabular-nums">{pesos(f.total)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Tarjeta>
    </>
  );
}

function Dato({
  etiqueta,
  valor,
  nota,
  tonoNota = "gris",
  href,
}: {
  etiqueta: string;
  valor: string;
  nota: string;
  tonoNota?: "verde" | "gris";
  href?: string;
}) {
  const contenido = (
    <>
      <p className="text-sm text-gris first-letter:uppercase">{etiqueta}</p>
      <p className="mt-1 font-marca text-2xl font-semibold tabular-nums">{valor}</p>
      <p className={`mt-1 text-xs first-letter:uppercase ${tonoNota === "verde" ? "text-verde" : "text-gris"}`}>{nota}</p>
    </>
  );
  return href ? (
    <Link href={href} className="block rounded-2xl border border-linea bg-white p-4 hover:border-verde">
      {contenido}
    </Link>
  ) : (
    <div className="rounded-2xl border border-linea bg-white p-4">{contenido}</div>
  );
}
