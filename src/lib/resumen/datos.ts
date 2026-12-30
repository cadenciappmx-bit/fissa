// Datos del resumen del mes y de los deducibles del paciente, leídos de la base.
// Recibe el cliente de Prisma (la app y las pruebas lo usan igual). Todo filtra por profesionalId.
import { estadoGasto } from "@/lib/gastos/reglas";
import type { PrismaClient } from "@/generated/prisma/client";
import { clasificar, totales, type Deducible, type TotalesDeducibles } from "./deducibles";
import { estimarIva, isrResico, pagosProvisionales612, type Iva, type Isr612, type IsrResico, type MesFiscal, type Regimen } from "./impuestos";

const DESFASE = 6 * 3_600_000; // centro de México, UTC−6 todo el año
const inicioMes = (anio: number, mes: number) => new Date(Date.UTC(anio, mes - 1, 1) + DESFASE); // mes 1..12
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (v: { toString(): string } | null | undefined) => (v == null ? 0 : Number(v.toString()));

/** Mes local (1..12) de una fecha, si cae en `anio`. */
function mesEn(fecha: Date, anio: number): number | null {
  const local = new Date(fecha.getTime() - DESFASE);
  return local.getUTCFullYear() === anio ? local.getUTCMonth() + 1 : null;
}

/** Un cobro: lo que entró en una fecha por una factura (toda, o un pago de una factura a plazos). */
export type Cobro = {
  facturaId: string;
  folio: string;
  nombre: string;
  fecha: Date;
  mes: number;
  forma: string;
  total: number;
  base: number;
  gravado: number;
  exento: number;
  iva: number;
  isrRetenido: number;
  ivaRetenido: number;
  ventaPublico: boolean;
};

export type MesCobrado = {
  mes: number;
  ingresos: number;
  gravado: number;
  exento: number;
  ivaCobrado: number;
  isrRetenido: number;
  ivaRetenido: number;
  cobrado: number; // con IVA y antes de retenciones: lo que te pagaron
  efectivo: number;
  facturado: number; // timbrado en el mes (facturas y globales)
  facturas: number;
  gastosCompras: { subtotal: number; iva: number; cuantas: number; sinDesglose: number };
  gastosOtros: { subtotal: number; iva: number };
};

/** Cobros del año, mes por mes, más lo facturado y los gastos. */
export async function datosDelAnio(db: PrismaClient, profesionalId: string, anio: number) {
  const desde = inicioMes(anio, 1);
  const hasta = inicioMes(anio + 1, 1);
  const [facturas, globales, compras, otros] = await Promise.all([
    db.factura.findMany({
      where: {
        profesionalId,
        estado: { in: ["TIMBRADA", "VENTA_PUBLICO"] },
        OR: [
          { timbrada: { gte: desde, lt: hasta } },
          { estado: "VENTA_PUBLICO", creado: { gte: desde, lt: hasta } },
          { deVentaPublico: true, creado: { gte: desde, lt: hasta } },
          { pagos: { some: { fecha: { gte: desde, lt: hasta } } } },
        ],
      },
      select: {
        id: true,
        serie: true,
        folio: true,
        estado: true,
        metodoPago: true,
        formaPago: true,
        timbrada: true,
        creado: true,
        deVentaPublico: true,
        subtotal: true,
        ivaTrasladado: true,
        isrRetenido: true,
        ivaRetenido: true,
        total: true,
        receptorNombre: true,
        paciente: { select: { nombre: true } },
        renglones: { select: { tratamientoIva: true, importe: true } },
        pagos: { where: { cancelado: null, uuidComplemento: { not: null }, fecha: { gte: desde, lt: hasta } }, select: { monto: true, fecha: true, formaPago: true } },
      },
      take: 20_000,
    }),
    db.facturaGlobal.findMany({ where: { profesionalId, estado: "TIMBRADA", timbrada: { gte: desde, lt: hasta } }, select: { timbrada: true, total: true } }),
    db.compraXml.findMany({
      where: { profesionalId, OR: [{ fecha: { gte: desde, lt: hasta } }, { pagada: { gte: desde, lt: hasta } }] },
      select: { fecha: true, total: true, subtotal: true, iva: true, formaPago: true, metodoPago: true, usoCfdi: true, categoria: true, pagada: true, excluida: true },
    }),
    db.gastoMes.findMany({ where: { profesionalId, anio } }),
  ]);

  const meses: MesCobrado[] = Array.from({ length: 12 }, (_, i) => ({
    mes: i + 1,
    ingresos: 0,
    gravado: 0,
    exento: 0,
    ivaCobrado: 0,
    isrRetenido: 0,
    ivaRetenido: 0,
    cobrado: 0,
    efectivo: 0,
    facturado: 0,
    facturas: 0,
    gastosCompras: { subtotal: 0, iva: 0, cuantas: 0, sinDesglose: 0 },
    gastosOtros: { subtotal: 0, iva: 0 },
  }));
  const cobros: Cobro[] = [];

  for (const f of facturas) {
    const total = num(f.total);
    const exento = f.renglones.filter((r) => r.tratamientoIva === "EXENTO").reduce((s, r) => s + num(r.importe), 0);
    const base = num(f.subtotal);
    const gravado = Math.max(0, base - exento);
    const ventaPublico = f.estado === "VENTA_PUBLICO";
    const eventos: { fecha: Date; parte: number; forma: string }[] =
      f.metodoPago === "PPD"
        ? f.pagos.map((p) => ({ fecha: p.fecha, parte: total > 0 ? num(p.monto) / total : 0, forma: p.formaPago }))
        : [{ fecha: ventaPublico || f.deVentaPublico ? f.creado : (f.timbrada ?? f.creado), parte: 1, forma: f.formaPago }];
    for (const e of eventos) {
      const mes = mesEn(e.fecha, anio);
      if (!mes) continue;
      const c: Cobro = {
        facturaId: f.id,
        folio: f.serie && f.folio ? `${f.serie}-${f.folio}` : "Venta",
        nombre: ventaPublico ? "Público en general" : (f.receptorNombre ?? f.paciente?.nombre ?? ""),
        fecha: e.fecha,
        mes,
        forma: e.forma,
        total: r2(total * e.parte),
        base: r2(base * e.parte),
        gravado: r2(gravado * e.parte),
        exento: r2(exento * e.parte),
        iva: r2(num(f.ivaTrasladado) * e.parte),
        isrRetenido: r2(num(f.isrRetenido) * e.parte),
        ivaRetenido: r2(num(f.ivaRetenido) * e.parte),
        ventaPublico,
      };
      cobros.push(c);
      const m = meses[mes - 1];
      m.ingresos += c.base;
      m.gravado += c.gravado;
      m.exento += c.exento;
      m.ivaCobrado += c.iva;
      m.isrRetenido += c.isrRetenido;
      m.ivaRetenido += c.ivaRetenido;
      // Lo que entró: el total ya trae restadas las retenciones; se suman para mostrar lo que pagó el paciente.
      m.cobrado += c.total;
      if (c.forma === "01") m.efectivo += c.total;
    }
    if (f.estado === "TIMBRADA" && f.timbrada) {
      const mes = mesEn(f.timbrada, anio);
      if (mes) {
        meses[mes - 1].facturado += total;
        meses[mes - 1].facturas++;
      }
    }
  }
  for (const g of globales) {
    const mes = g.timbrada ? mesEn(g.timbrada, anio) : null;
    if (mes) {
      meses[mes - 1].facturado += num(g.total);
      meses[mes - 1].facturas++;
    }
  }
  for (const c of compras) {
    // Mis gastos decide si cuenta y en qué mes (lo no deducible, lo personal y lo que falta pagar no se suman).
    const e = estadoGasto({ ...c, total: num(c.total) });
    const mes = e.cuando ? mesEn(e.cuando, anio) : null;
    if (!mes) continue;
    const g = meses[mes - 1].gastosCompras;
    g.cuantas++;
    if (c.subtotal == null) {
      // Compras importadas antes de guardar el desglose: se cuentan completas, sin IVA que acreditar.
      g.subtotal += num(c.total);
      g.sinDesglose++;
    } else {
      if (e.isr) g.subtotal += num(c.subtotal);
      if (e.iva) g.iva += num(c.iva);
    }
  }
  for (const o of otros) {
    if (o.mes >= 1 && o.mes <= 12) meses[o.mes - 1].gastosOtros = { subtotal: num(o.subtotal), iva: num(o.iva) };
  }
  for (const m of meses) {
    for (const k of ["ingresos", "gravado", "exento", "ivaCobrado", "isrRetenido", "ivaRetenido", "cobrado", "efectivo", "facturado"] as const) m[k] = r2(m[k]);
    m.gastosCompras.subtotal = r2(m.gastosCompras.subtotal);
    m.gastosCompras.iva = r2(m.gastosCompras.iva);
  }
  return { meses, cobros };
}

export type PorCobrar = { facturaId: string; folio: string; nombre: string; total: number; saldo: number; timbrada: Date };

export async function facturasPorCobrar(db: PrismaClient, profesionalId: string): Promise<PorCobrar[]> {
  const ppd = await db.factura.findMany({
    where: { profesionalId, estado: "TIMBRADA", metodoPago: "PPD" },
    select: {
      id: true,
      serie: true,
      folio: true,
      total: true,
      timbrada: true,
      receptorNombre: true,
      pagos: { where: { cancelado: null, uuidComplemento: { not: null } }, select: { monto: true } },
    },
    orderBy: { timbrada: "asc" },
    take: 500,
  });
  return ppd
    .map((f) => ({
      facturaId: f.id,
      folio: `${f.serie}-${f.folio}`,
      nombre: f.receptorNombre ?? "",
      total: num(f.total),
      saldo: r2(num(f.total) - f.pagos.reduce((s, p) => s + num(p.monto), 0)),
      timbrada: f.timbrada!,
    }))
    .filter((f) => f.saldo > 0.005);
}

export type ResumenDelMes = {
  anio: number;
  mes: number;
  regimen: Regimen | null;
  datos: MesCobrado;
  gastos: number;
  ivaGastos: number;
  isr: IsrResico | Isr612 | null;
  iva: Iva;
  apartar: number;
  efectivo: Cobro[];
  ingresosDelAnio: number;
};

/** El resumen de un mes con el estimado de ISR (612 o RESICO) e IVA. */
export async function resumenDelMes(db: PrismaClient, profesionalId: string, anio: number, mes: number, regimen: string | null): Promise<ResumenDelMes> {
  const { meses, cobros } = await datosDelAnio(db, profesionalId, anio);
  const datos = meses[mes - 1];
  const gastos = r2(datos.gastosCompras.subtotal + datos.gastosOtros.subtotal);
  const ivaGastos = r2(datos.gastosCompras.iva + datos.gastosOtros.iva);
  const fiscales: MesFiscal[] = meses.slice(0, mes).map((m) => ({
    ingresos: m.ingresos,
    gastos: r2(m.gastosCompras.subtotal + m.gastosOtros.subtotal),
    isrRetenido: m.isrRetenido,
  }));
  const ingresosDelAnio = r2(fiscales.reduce((s, m) => s + m.ingresos, 0));
  const r = regimen === "612" || regimen === "626" ? regimen : null;
  const isr = r === "626" ? isrResico(fiscales[mes - 1], ingresosDelAnio) : r === "612" ? pagosProvisionales612(fiscales)[mes - 1] : null;
  const iva = estimarIva({ gravado: datos.gravado, exento: datos.exento, ivaCobrado: datos.ivaCobrado, ivaRetenido: datos.ivaRetenido, ivaGastos });
  return {
    anio,
    mes,
    regimen: r,
    datos,
    gastos,
    ivaGastos,
    isr,
    iva,
    apartar: r2((isr?.aPagar ?? 0) + iva.aPagar),
    efectivo: cobros.filter((c) => c.mes === mes && c.forma === "01").sort((a, b) => a.fecha.getTime() - b.fecha.getTime()),
    ingresosDelAnio,
  };
}

// ───────── Deducibles ─────────

const seleccionDeducible = {
  id: true,
  pacienteId: true,
  serie: true,
  folio: true,
  estado: true,
  usoCfdi: true,
  formaPago: true,
  metodoPago: true,
  receptorRfc: true,
  receptorRegimen: true,
  receptorNombre: true,
  timbrada: true,
  total: true,
  avisos: true,
  renglones: { select: { conceptoRef: true, descripcion: true }, orderBy: { orden: "asc" as const } },
  pagos: { select: { monto: true, fecha: true, formaPago: true, cancelado: true, uuidComplemento: true } },
} as const;

async function facturasDeducibles(db: PrismaClient, profesionalId: string, anio: number, pacienteId?: string) {
  const desde = inicioMes(anio, 1);
  const hasta = inicioMes(anio + 1, 1);
  const facturas = await db.factura.findMany({
    where: {
      profesionalId,
      pacienteId: pacienteId ?? { not: null },
      estado: "TIMBRADA",
      OR: [{ timbrada: { gte: desde, lt: hasta } }, { pagos: { some: { fecha: { gte: desde, lt: hasta } } } }],
    },
    select: seleccionDeducible,
    orderBy: { timbrada: "asc" },
    take: 20_000,
  });
  return facturas.map((f) => ({
    pacienteId: f.pacienteId!,
    receptorNombre: f.receptorNombre,
    receptorRfc: f.receptorRfc,
    d: clasificar(
      {
        ...f,
        total: num(f.total),
        pagos: f.pagos.map((p) => ({ monto: num(p.monto), fecha: p.fecha, formaPago: p.formaPago, vigente: !p.cancelado && Boolean(p.uuidComplemento) })),
      },
      anio,
    ),
  }));
}

export async function deduciblesDePaciente(db: PrismaClient, profesionalId: string, pacienteId: string, anio: number): Promise<{ lista: Deducible[]; totales: TotalesDeducibles }> {
  const lista = (await facturasDeducibles(db, profesionalId, anio, pacienteId)).flatMap((x) => (x.d ? [x.d] : []));
  return { lista, totales: totales(lista) };
}

export type PacienteDeducible = {
  pacienteId: string;
  nombre: string;
  rfc: string | null;
  email: string | null;
  telefono: string | null;
  totales: TotalesDeducibles;
  envio: { correoEnviadoA: string | null; correoEnviado: Date | null; compartido: Date | null } | null;
};

/** Pacientes con facturas pedidas para deducir en el año, con lo deducible y si ya se les mandó. */
export async function pacientesConDeducibles(db: PrismaClient, profesionalId: string, anio: number): Promise<PacienteDeducible[]> {
  const filas = await facturasDeducibles(db, profesionalId, anio);
  const porPaciente = new Map<string, Deducible[]>();
  for (const f of filas) if (f.d && f.d.estado !== "OTRO_USO") porPaciente.set(f.pacienteId, [...(porPaciente.get(f.pacienteId) ?? []), f.d]);
  if (!porPaciente.size) return [];
  const pacientes = await db.paciente.findMany({
    where: { profesionalId, id: { in: [...porPaciente.keys()] } },
    select: { id: true, nombre: true, rfc: true, email: true, telefono: true, deducibles: { where: { anio }, select: { correoEnviadoA: true, correoEnviado: true, compartido: true } } },
  });
  return pacientes
    .map((p) => ({
      pacienteId: p.id,
      nombre: p.nombre,
      rfc: p.rfc,
      email: p.email,
      telefono: p.telefono,
      totales: totales(porPaciente.get(p.id)!),
      envio: p.deducibles[0] ?? null,
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
