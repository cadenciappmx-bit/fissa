import Link from "next/link";
import type { Metadata } from "next";
import { Icono } from "@/components/sistema/iconos";
import { TarjetaDato } from "@/components/sistema/tarjeta-dato";
import { EncabezadoPagina, Etiqueta, Tarjeta, Vacio } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { FORMAS_DE_PAGO } from "@/lib/fiscal/motor";
import { CATEGORIAS, estadoGasto, type Categoria } from "@/lib/gastos/reglas";
import { ultimosMeses } from "@/lib/meses";
import { AccionesGasto, SubirGastos } from "./componentes";

export const metadata: Metadata = { title: "Mis gastos" };

const NOMBRES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const clave = (anio: number, mes: number) => `${anio}-${String(mes).padStart(2, "0")}`;
const FORMA = new Map<string, string>([...FORMAS_DE_PAGO.map((f) => [f.clave, f.texto] as [string, string]), ["99", "Por definir"]]);
const ZONA_MS = 6 * 3_600_000;
const dia = (d: Date) => new Date(d.getTime() - ZONA_MS).toLocaleDateString("es-MX", { day: "numeric", month: "short", timeZone: "UTC" });
const enMes = (d: Date | null, inicio: Date, fin: Date) => Boolean(d && d >= inicio && d < fin);

export default async function MisGastos({ searchParams }: PageProps<"/app/gastos">) {
  const { profesional: sesion } = await requerirProfesional("resumen");
  const parametros = await searchParams;
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: sesion.id }, select: { id: true, rfc: true, regimenFiscal: true } });

  const meses = ultimosMeses(new Date(), 12);
  const elegido = meses.find((m) => clave(m.anio, m.mes + 1) === parametros.mes) ?? meses[meses.length - 1];
  const i = meses.indexOf(elegido);
  const [anterior, siguiente] = [meses[i - 1], meses[i + 1]];
  const nombre = `${elegido.largo} ${elegido.anio}`;

  const compras = await db.compraXml.findMany({
    where: { profesionalId: profesional.id, OR: [{ fecha: { gte: elegido.inicio, lt: elegido.fin } }, { pagada: { gte: elegido.inicio, lt: elegido.fin } }] },
    orderBy: { fecha: "desc" },
    take: 1000,
  });
  const gastos = compras.map((c) => {
    const e = estadoGasto({ ...c, total: Number(c.total) });
    const cuentaAqui = enMes(e.cuando, elegido.inicio, elegido.fin);
    return { c, e, cuentaAqui, subtotal: Number(c.subtotal ?? c.total), iva: Number(c.iva ?? 0) };
  });
  const isr = gastos.filter((g) => g.cuentaAqui && g.e.isr).reduce((s, g) => s + g.subtotal, 0);
  const iva = gastos.filter((g) => g.cuentaAqui && g.e.iva).reduce((s, g) => s + g.iva, 0);
  const noCuentan = gastos.filter((g) => !g.e.cuando && g.e.texto !== "A crédito").length;
  const porPagar = gastos.filter((g) => g.e.texto === "A crédito");
  const resico = profesional.regimenFiscal === "626";

  const navegar = (m: (typeof meses)[number] | undefined, atras: boolean) =>
    m && (
      <Link
        href={`/app/gastos?mes=${clave(m.anio, m.mes + 1)}`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-control border border-linea bg-white px-3.5 text-sm font-semibold capitalize shadow-tarjeta hover:border-verde/50 hover:text-verde"
      >
        {atras && <Icono nombre="ChevronRight" className="size-4 rotate-180" />}
        {NOMBRES[m.mes]}
        {!atras && <Icono nombre="ChevronRight" className="size-4" />}
      </Link>
    );

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo={<span className="first-letter:uppercase">Gastos de {nombre}</span>}
        descripcion="Sube los XML de lo que pagas para tu consultorio: se suman solos a tu Resumen para calcular cuánto apartar."
        acciones={
          <nav aria-label="Cambiar de mes" className="flex gap-2">
            {navegar(anterior, true)}
            {navegar(siguiente, false)}
          </nav>
        }
      />

      <ComoAyudan abierto={compras.length === 0} resico={resico} />

      <section aria-label="Totales del mes" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TarjetaDato
          etiqueta="Gastos que cuentan"
          valor={pesos(isr)}
          nota={resico ? "En RESICO no se restan del ISR" : "Sin IVA: se restan de tus ingresos"}
          icono="ReceiptText"
          tono="destacada"
        />
        <TarjetaDato etiqueta="IVA que se resta" valor={pesos(iva)} nota="Del IVA que cobraste" icono="PiggyBank" tono="menta" />
        <TarjetaDato
          etiqueta="Por pagar"
          valor={pesos(porPagar.reduce((s, g) => s + Number(g.c.total), 0))}
          nota={porPagar.length ? `${porPagar.length} a crédito: cuentan al pagarlas` : "Nada a crédito"}
          icono="Clock3"
          notaApagada
        />
        <TarjetaDato etiqueta="No cuentan" valor={String(noCuentan)} nota={noCuentan ? "Revisa el motivo en cada una" : "Todas se pueden deducir"} icono="TriangleAlert" notaApagada />
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] [&>*]:min-w-0">
        <Tarjeta className="space-y-4">
          <div>
            <h2 className="titulo-seccion">Sube tus facturas de gastos</h2>
            <p className="text-sm text-gris">
              Renta, luz, teléfono, material, gasolina, tu contador… Sube los XML que te mandan o el ZIP de «facturas recibidas» del portal del SAT. No guardamos
              el archivo.
            </p>
          </div>
          {profesional.rfc ? (
            <SubirGastos />
          ) : (
            <p className="text-sm">
              Primero{" "}
              <Link href="/app/alta/datos-fiscales" className="font-semibold text-verde hover:underline">
                registra tu RFC
              </Link>
              : tus gastos se revisan contra él.
            </p>
          )}
          <details className="rounded-control bg-hueso/70 p-3 text-sm text-gris">
            <summary className="font-semibold text-tinta">¿Qué gastos no cuentan?</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Los pagados en efectivo de más de $2,000, y la gasolina pagada en efectivo.</li>
              <li>Las facturas pedidas para tus deducciones personales (uso D01 a D10) o «sin efectos fiscales».</li>
              <li>Las de compras a crédito, hasta que las pagues.</li>
              <li>Las inversiones (equipo, cómputo, mobiliario) restan su IVA, pero su ISR se deduce en partes cada año.</li>
            </ul>
            <p className="mt-2">Es un estimado para apartar: no sustituye a tu contador.</p>
          </details>
          <p className="text-sm text-gris">
            ¿Gastos sin XML? Anótalos en tu{" "}
            <Link href={`/app/resumen?mes=${clave(elegido.anio, elegido.mes + 1)}`} className="font-semibold text-verde hover:underline">
              Resumen
            </Link>
            . ¿Son productos que revendes? Súbelos en{" "}
            <Link href="/app/productos" className="font-semibold text-verde hover:underline">
              Mis productos
            </Link>{" "}
            para que también entren a tu catálogo.
          </p>
        </Tarjeta>

        <section aria-label="Facturas de gastos" className="rounded-tarjeta border border-linea bg-white shadow-tarjeta">
          <div className="flex items-center justify-between gap-3 border-b border-linea-suave px-5 py-4">
            <h2 className="titulo-seccion">Facturas del mes</h2>
            <span className="text-sm text-gris">{gastos.length}</span>
          </div>
          {gastos.length === 0 ? (
            <Vacio icono="ReceiptText" titulo={`Sin gastos en ${elegido.largo}`}>
              Sube tus XML y aquí verás cada factura, si se puede deducir y por qué.
            </Vacio>
          ) : (
            <ul className="divide-y divide-linea-suave" aria-label={`Gastos de ${nombre}`}>
              {gastos.map(({ c, e, cuentaAqui, subtotal, iva }) => {
                const proveedor = c.emisorNombre ?? c.emisorRfc;
                return (
                  <li key={c.id} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                    <span className="grid size-10 shrink-0 place-items-center rounded-control bg-menta text-verde" aria-hidden>
                      <Icono nombre={c.categoria === "renta" ? "Building2" : c.categoria === "gasolina" ? "MapPin" : c.categoria === "productos" ? "ShoppingBag" : "ReceiptText"} className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="min-w-0 truncate font-medium text-tinta">{proveedor}</p>
                        <p className={`cifra shrink-0 font-semibold ${e.cuando ? "text-tinta" : "text-gris line-through decoration-gris/50"}`}>{pesos(Number(c.total))}</p>
                      </div>
                      <p className="text-sm text-gris">
                        {dia(c.fecha)} · {CATEGORIAS[(c.categoria as Categoria) ?? "otros"] ?? CATEGORIAS.otros}
                        {c.formaPago ? ` · ${FORMA.get(c.formaPago) ?? c.formaPago}` : ""} · {pesos(subtotal)} + IVA {pesos(iva)}
                        {c.origen === "PRODUCTOS" ? " · desde Mis productos" : ""}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
                        {c.metodoPago === "PPD" && c.pagada && <Etiqueta tono="verde">Pagada {dia(c.pagada)}</Etiqueta>}
                        {e.cuando && !cuentaAqui && <Etiqueta tono="gris">Cuenta en otro mes</Etiqueta>}
                      </div>
                      {e.motivo && <p className="text-sm text-gris">{e.motivo}</p>}
                    </div>
                    <AccionesGasto
                      g={{ id: c.id, proveedor, metodoPago: c.metodoPago, pagada: Boolean(c.pagada), excluida: c.excluida, deGasto: c.origen === "GASTO" }}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/** Explicación corta para quien no sabe de impuestos: abierta cuando el mes no tiene gastos, cerrada después. */
function ComoAyudan({ abierto, resico }: { abierto: boolean; resico: boolean }) {
  const puntos = [
    {
      icono: "FileText" as const,
      titulo: "Aquí no facturas nada",
      texto: "Solo lees las facturas que otros te dan cuando pagas algo del consultorio. No se timbra ni se manda nada al SAT.",
    },
    resico
      ? {
          icono: "Wallet" as const,
          titulo: "En RESICO no bajan tu ISR",
          texto: "Tu ISR se calcula sobre lo que cobras, sin restar gastos. Aun así te conviene subirlos: bajan tu IVA.",
        }
      : {
          icono: "Wallet" as const,
          titulo: "Bajan tu ISR",
          texto: "Pagas ISR sobre lo que cobras menos tus gastos. Si cobraste $30,000 y gastaste $10,000, pagas sobre $20,000.",
        },
    {
      icono: "PiggyBank" as const,
      titulo: "Bajan tu IVA",
      texto: "Pagas el IVA que cobraste menos el que pagaste en tus gastos. Si cobraste $4,800 y pagaste $1,600, pagas $3,200.",
    },
  ];
  return (
    <details open={abierto} className="group/ayuda rounded-tarjeta border border-linea bg-white shadow-tarjeta">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden">
        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-menta text-verde" aria-hidden>
          <Icono nombre="CircleHelp" className="size-[18px]" />
        </span>
        <span className="flex-1 font-semibold text-tinta">¿Para qué sirve subir tus gastos?</span>
        <Icono nombre="ChevronDown" className="size-5 text-gris transition-transform duration-200 group-open/ayuda:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="space-y-4 border-t border-linea-suave px-5 pt-4 pb-5">
        <ul className="grid gap-4 md:grid-cols-3">
          {puntos.map((p) => (
            <li key={p.titulo} className="flex gap-3">
              <Icono nombre={p.icono} className="mt-0.5 size-5 shrink-0 text-verde" />
              <div>
                <p className="font-semibold text-tinta">{p.titulo}</p>
                <p className="text-sm text-gris">{p.texto}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="rounded-control bg-hueso/70 px-4 py-3 text-sm text-gris">
          <strong className="text-tinta">Para que tus gastos cuenten:</strong> pide la factura con uso «G03 Gastos en general» y paga con tarjeta o
          transferencia. Con este total, tu Resumen te dice cuánto apartar. No presentamos tu declaración y no sustituimos a tu contador.
        </p>
      </div>
    </details>
  );
}
