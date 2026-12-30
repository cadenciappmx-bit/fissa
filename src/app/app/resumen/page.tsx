import type { Metadata } from "next";
import Link from "next/link";
import { Icono } from "@/components/sistema/iconos";
import { TarjetaDato } from "@/components/sistema/tarjeta-dato";
import { Aviso, BotonA, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import { ultimosMeses } from "@/lib/meses";
import { puede } from "@/lib/permisos";
import { facturasPorCobrar, resumenDelMes } from "@/lib/resumen/datos";
import { fechaLimite, FUENTES_ISR } from "@/lib/resumen/impuestos";
import { FormularioGastos } from "./gastos";

export const metadata: Metadata = { title: "Resumen del mes" };

const NOMBRES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
// «Del 1 de enero al 31 de diciembre de 2026»: el ISR del 612 se calcula con lo acumulado desde enero del mismo año.
const periodoDelAnio = (anio: number, mes: number) => {
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return mes === 1 ? `Del 1 al ${ultimo} de enero de ${anio}` : `Del 1 de enero al ${ultimo} de ${NOMBRES[mes - 1]} de ${anio}`;
};
const clave = (anio: number, mes: number) => `${anio}-${String(mes).padStart(2, "0")}`;
const porcentaje = (n: number) => `${(n * 100).toLocaleString("es-MX", { maximumFractionDigits: 2 })}%`;

export default async function ResumenDelMes({ searchParams }: PageProps<"/app/resumen">) {
  const { usuario, profesional: sesion } = await requerirProfesional("resumen");
  const parametros = await searchParams;
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: sesion.id }, select: { id: true, regimenFiscal: true } });

  // Los últimos 12 meses; el que se pide en ?mes=AAAA-MM o el actual.
  const meses = ultimosMeses(new Date(), 12).map((m) => ({ anio: m.anio, mes: m.mes + 1 }));
  const pedido = typeof parametros.mes === "string" ? parametros.mes : "";
  const elegido = meses.find((m) => clave(m.anio, m.mes) === pedido) ?? meses[meses.length - 1];
  const i = meses.indexOf(elegido);
  const anterior = meses[i - 1];
  const siguiente = meses[i + 1];
  const nombre = `${NOMBRES[elegido.mes - 1]} ${elegido.anio}`;

  const [r, porCobrar] = await Promise.all([
    resumenDelMes(db, profesional.id, elegido.anio, elegido.mes, profesional.regimenFiscal),
    facturasPorCobrar(db, profesional.id),
  ]);
  const limite = fechaLimite(elegido.anio, elegido.mes);
  const totalPorCobrar = porCobrar.reduce((s, f) => s + f.saldo, 0);
  const totalEfectivo = r.efectivo.reduce((s, c) => s + c.total, 0);
  const puedeEditar = puede(usuario.rol, "configuracion") || puede(usuario.rol, "resumen");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="titulo-pagina">
            Resumen de {nombre}
          </h1>
          <p className="text-gris">Lo que facturaste, lo que te pagaron y cuánto apartar para tus impuestos.</p>
        </div>
        <nav aria-label="Cambiar de mes" className="flex items-center gap-2 text-sm">
          {anterior ? (
            <Link
              href={`/app/resumen?mes=${clave(anterior.anio, anterior.mes)}`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-control border border-linea bg-white px-3.5 font-semibold shadow-tarjeta hover:border-verde/50 hover:text-verde"
            >
              <Icono nombre="ChevronRight" className="size-4 rotate-180" />
              <span className="capitalize">{NOMBRES[anterior.mes - 1]}</span>
            </Link>
          ) : null}
          {siguiente ? (
            <Link
              href={`/app/resumen?mes=${clave(siguiente.anio, siguiente.mes)}`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-control border border-linea bg-white px-3.5 font-semibold shadow-tarjeta hover:border-verde/50 hover:text-verde"
            >
              <span className="capitalize">{NOMBRES[siguiente.mes - 1]}</span>
              <Icono nombre="ChevronRight" className="size-4" />
            </Link>
          ) : null}
        </nav>
      </div>

      <section aria-label={`Números de ${nombre}`} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <TarjetaDato
          tono="destacada"
          icono="Wallet"
          etiqueta="Facturaste"
          valor={pesos(r.datos.facturado)}
          nota={`${r.datos.facturas} ${r.datos.facturas === 1 ? "factura timbrada" : "facturas timbradas"}`}
          notaApagada
        />
        <TarjetaDato tono="menta" icono="Banknote" etiqueta="Te pagaron" valor={pesos(r.datos.cobrado)} nota="Es lo que cuenta para tus impuestos" notaApagada />
        <TarjetaDato
          icono="ReceiptText"
          etiqueta="IVA que cobraste"
          valor={pesos(r.datos.ivaCobrado)}
          nota={r.datos.ivaCobrado ? "Incluido en lo que te pagaron" : "Tus cobros no llevaron IVA"}
          notaApagada
        />
        <TarjetaDato
          icono="Clock3"
          etiqueta="Por cobrar"
          valor={pesos(totalPorCobrar)}
          nota={porCobrar.length ? `${porCobrar.length} con pago pendiente` : "Nada pendiente"}
          notaApagada
        />
      </section>

      <Tarjeta className="space-y-4" aria-labelledby="apartar">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="apartar" className="titulo-seccion">
              Cuánto apartar
            </h2>
            <p className="text-sm text-gris">
              Lo de {NOMBRES[elegido.mes - 1]} se declara en {NOMBRES[limite.mes - 1]}: a más tardar el {limite.dia} de {NOMBRES[limite.mes - 1]} de{" "}
              {limite.anio}.
            </p>
          </div>
          <p className="font-marca text-3xl font-semibold tabular-nums text-verde" data-testid="apartar">
            {pesos(r.apartar)}
          </p>
        </div>

        {!r.regimen && (
          <Aviso tipo="aviso" titulo="Falta tu régimen fiscal">
            Sin él no podemos estimar tu ISR.{" "}
            <Link href="/app/alta/datos-fiscales" className="font-semibold underline">
              Captúralo en tus datos fiscales
            </Link>
            .
          </Aviso>
        )}

        <dl className="divide-y divide-linea rounded-xl border border-linea">
          {r.isr && (
            <div className="space-y-1 p-4">
              <div className="flex justify-between gap-3">
                <dt className="font-medium">ISR estimado</dt>
                <dd className="font-semibold tabular-nums">{pesos(r.isr.aPagar)}</dd>
              </div>
              {r.isr.regimen === "626" ? (
                <ul className="space-y-0.5 text-sm text-gris">
                  <li>
                    RESICO: {porcentaje(r.isr.tasa)} de lo que te pagaron sin IVA ({pesos(r.datos.ingresos)}) = {pesos(r.isr.causado)}. Sin restar gastos.
                  </li>
                  {r.isr.retenido > 0 && <li>Menos lo que te retuvieron empresas: {pesos(r.isr.retenido)}.</li>}
                  {r.isr.sobreLimite && <li className="text-tinta">Tus ingresos del año pasan de $3.5 millones: ya no puedes seguir en RESICO. Habla con tu contador.</li>}
                </ul>
              ) : (
                <ul className="space-y-0.5 text-sm text-gris">
                  <li>
                    {periodoDelAnio(elegido.anio, elegido.mes)} te pagaron {pesos(r.isr.ingresosAcumulados)} sin IVA y gastaste{" "}
                    {pesos(r.isr.gastosAcumulados)}. El ISR se calcula con lo acumulado en el año.
                  </li>
                  <li>
                    ISR del año con la tarifa del SAT sobre {pesos(r.isr.base)}: {pesos(r.isr.causado)}.
                  </li>
                  {r.isr.retenidoAcumulado > 0 && <li>Menos lo que te retuvieron empresas en el año: {pesos(r.isr.retenidoAcumulado)}.</li>}
                  {r.isr.pagosAnteriores > 0 && <li>Menos lo estimado en los meses anteriores: {pesos(r.isr.pagosAnteriores)}.</li>}
                </ul>
              )}
            </div>
          )}
          <div className="space-y-1 p-4">
            <div className="flex justify-between gap-3">
              <dt className="font-medium">IVA</dt>
              <dd className="font-semibold tabular-nums">{pesos(r.iva.aPagar)}</dd>
            </div>
            {r.iva.todoExento ? (
              <p className="text-sm text-gris">Lo que te pagaron este mes está exento: no pagas IVA. El IVA de tus gastos no se recupera.</p>
            ) : (
              <ul className="space-y-0.5 text-sm text-gris">
                <li>IVA que cobraste: {pesos(r.datos.ivaCobrado)}.</li>
                {r.ivaGastos > 0 && (
                  <li>
                    Menos el IVA de tus gastos{r.iva.proporcion < 1 ? ` en la parte que cobras con IVA (${porcentaje(r.iva.proporcion)})` : ""}: {pesos(r.iva.acreditable)}.
                  </li>
                )}
                {r.datos.ivaRetenido > 0 && <li>Menos lo que te retuvieron empresas: {pesos(r.datos.ivaRetenido)}.</li>}
                {r.iva.aFavor > 0 && <li className="text-tinta">Te queda un saldo a favor de {pesos(r.iva.aFavor)}.</li>}
              </ul>
            )}
          </div>
        </dl>
        <Aviso tipo="info" titulo={`Y la declaración anual, en abril de ${elegido.anio + 1}`}>
          Lo que pagas cada mes es un pago provisional: un adelanto de tu ISR. En abril de {elegido.anio + 1} presentas la declaración anual de{" "}
          {elegido.anio}, donde se suma todo el año y se descuentan estos pagos; puede salir a pagar, en ceros o a tu favor. El IVA no
          entra ahí: se paga cada mes y queda saldado.
        </Aviso>
        <p className="text-xs text-gris">
          Es un estimado para que apartes, con lo que registraste en Fissa: no sustituye a tu contador ni a tu declaración. Tarifas: {FUENTES_ISR.tarifa}; {FUENTES_ISR.resico}.
        </p>
      </Tarjeta>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Tarjeta className="space-y-3">
          <h2 className="font-semibold">Gastos del mes</h2>
          <p className="text-sm text-gris">
            Gastos con XML que cuentan: <strong className="text-tinta">{pesos(r.datos.gastosCompras.subtotal)}</strong> sin IVA
            {r.datos.gastosCompras.iva > 0 ? ` y ${pesos(r.datos.gastosCompras.iva)} de IVA` : ""} ({r.datos.gastosCompras.cuantas}{" "}
            {r.datos.gastosCompras.cuantas === 1 ? "factura" : "facturas"}).{" "}
            <Link href={`/app/gastos?mes=${clave(elegido.anio, elegido.mes)}`} className="font-semibold text-verde hover:underline">
              Ver o subir en Mis gastos
            </Link>
          </p>
          {r.datos.gastosCompras.sinDesglose > 0 && (
            <p className="text-sm text-gris">{r.datos.gastosCompras.sinDesglose} de esas compras se subieron antes de guardar su IVA: se cuentan completas, sin IVA que acreditar.</p>
          )}
          <FormularioGastos mes={clave(elegido.anio, elegido.mes)} subtotal={r.datos.gastosOtros.subtotal} iva={r.datos.gastosOtros.iva} puedeEditar={puedeEditar} />
          <p className="text-xs text-gris">Solo cuentan gastos de tu consulta con factura a tu nombre. Los de más de $2,000 tienen que pagarse con tarjeta, transferencia o cheque.</p>
        </Tarjeta>

        <Tarjeta className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-semibold">Pagos en efectivo</h2>
            <span className="text-sm tabular-nums text-gris">{pesos(totalEfectivo)}</span>
          </div>
          {r.efectivo.length === 0 ? (
            <p className="text-sm text-gris">Este mes nadie te pagó en efectivo.</p>
          ) : (
            <>
              <p className="text-sm text-gris">Para ti son ingresos igual. Tus pacientes no pueden deducir lo que pagan en efectivo.</p>
              <ul className="divide-y divide-linea text-sm">
                {r.efectivo.map((c, k) => (
                  <li key={`${c.facturaId}-${k}`} className="flex min-w-0 justify-between gap-3 py-2">
                    <Link href={`/app/facturas/${c.facturaId}`} className="block min-w-0 truncate hover:text-verde">
                      {c.nombre} <span className="text-gris">· {c.folio} · {fechaCorta(c.fecha)}</span>
                    </Link>
                    <span className="tabular-nums">{pesos(c.total)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Tarjeta>
      </div>

      <Tarjeta className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-semibold">Facturas por cobrar</h2>
          <span className="text-sm tabular-nums text-gris">{pesos(totalPorCobrar)}</span>
        </div>
        {porCobrar.length === 0 ? (
          <p className="text-sm text-gris">Nadie te debe: todas tus facturas a plazos están pagadas.</p>
        ) : (
          <ul className="divide-y divide-linea text-sm">
            {porCobrar.map((f) => (
              <li key={f.facturaId} className="flex flex-wrap justify-between gap-3 py-2">
                <Link href={`/app/facturas/${f.facturaId}`} className="block min-w-0 truncate hover:text-verde">
                  {f.nombre} <span className="text-gris">· {f.folio} · desde el {fechaCorta(f.timbrada)}</span>
                </Link>
                <span className="tabular-nums">
                  Debe {pesos(f.saldo)} <span className="text-gris">de {pesos(f.total)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <Tarjeta className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Para tu contador</h2>
          <p className="text-sm text-gris">El PDF y el XML de todo lo que timbraste en {nombre}: facturas, globales y complementos de pago.</p>
        </div>
        <BotonA href={`/app/facturas/descargar?mes=${clave(elegido.anio, elegido.mes)}`} variante="secundario" download>
          Descargar el mes (ZIP)
        </BotonA>
      </Tarjeta>
    </div>
  );
}

