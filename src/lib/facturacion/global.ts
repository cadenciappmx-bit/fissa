import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { periodoCerrado, periodoDe } from "@/lib/fiscal/periodos";
import { cfdiDesdeComprobante, totalesDelCfdi } from "./cfdi";
import { comprobanteDeGlobal, formaPagoDeGlobal, renglonesDeGlobal, totalesDeGlobal } from "./comprobante";
import { ErrorTimbrado, proveedorDe, proveedorFacturacion } from "./proveedor";

// Factura global: junta las ventas al público de un consultorio por periodo (diario, semanal, quincenal o
// mensual, según elija el profesional) y la timbra sola dentro de las 24 horas del cierre (RMF 2.7.1.21).

export type ResultadoGlobales = { timbradas: number; errores: string[] };

/**
 * Arma las globales de los periodos que ya cerraron y timbra las pendientes. La llaman el cron diario,
 * el tablero al abrirse (por si el cron no corrió) y el botón «Timbrar ahora».
 * Sin `reintentar`, las que ya fallaron se dejan para el cron o el botón: así abrir el tablero no insiste.
 */
export async function generarGlobalesPendientes(
  opciones: { ahora?: Date; profesionalId?: string; reintentar?: boolean } = {},
): Promise<ResultadoGlobales> {
  const ahora = opciones.ahora ?? new Date();
  const delProfesional = opciones.profesionalId ? { profesionalId: opciones.profesionalId } : {};

  const sueltas = await db.factura.findMany({
    where: { estado: "VENTA_PUBLICO", facturaGlobalId: null, ...delProfesional, profesional: { facturapiOrgId: { not: null } } },
    select: { id: true, creado: true, profesionalId: true, consultorioId: true, profesional: { select: { periodicidadGlobal: true } } },
  });
  const grupos = new Map<string, { profesionalId: string; consultorioId: string; periodo: ReturnType<typeof periodoDe>; periodicidad: (typeof sueltas)[number]["profesional"]["periodicidadGlobal"]; ids: string[] }>();
  for (const v of sueltas) {
    const periodicidad = v.profesional.periodicidadGlobal;
    const periodo = periodoDe(v.creado, periodicidad);
    if (!periodoCerrado(periodo, ahora)) continue;
    const clave = `${v.profesionalId}|${v.consultorioId}|${periodicidad}|${periodo.inicio.toISOString()}`;
    const g = grupos.get(clave) ?? { profesionalId: v.profesionalId, consultorioId: v.consultorioId, periodo, periodicidad, ids: [] };
    g.ids.push(v.id);
    grupos.set(clave, g);
  }
  for (const g of grupos.values()) {
    // Si ya hay una global sin timbrar de ese periodo (por ejemplo, porque falló), las ventas se suman a ella.
    const abierta =
      (await db.facturaGlobal.findFirst({
        where: { profesionalId: g.profesionalId, consultorioId: g.consultorioId, estado: "ABIERTA", periodicidad: g.periodicidad, inicio: g.periodo.inicio },
        select: { id: true },
      })) ??
      (await db.facturaGlobal.create({
        data: {
          profesionalId: g.profesionalId,
          consultorioId: g.consultorioId,
          periodicidad: g.periodicidad,
          inicio: g.periodo.inicio,
          fin: g.periodo.fin,
          meses: g.periodo.meses,
          anio: g.periodo.anio,
        },
        select: { id: true },
      }));
    await db.factura.updateMany({ where: { id: { in: g.ids }, estado: "VENTA_PUBLICO", facturaGlobalId: null }, data: { facturaGlobalId: abierta.id } });
  }

  const pendientes = await db.facturaGlobal.findMany({
    where: { estado: "ABIERTA", facturapiId: null, fin: { lte: ahora }, ...delProfesional, ...(opciones.reintentar ? {} : { error: null }) },
    select: { id: true },
    orderBy: { inicio: "asc" },
  });
  const resultado: ResultadoGlobales = { timbradas: 0, errores: [] };
  for (const g of pendientes) {
    const r = await timbrarGlobal(g.id);
    if (r.ok && r.timbrada) resultado.timbradas++;
    if (!r.ok) resultado.errores.push(r.error);
  }
  return resultado;
}

export type ResultadoGlobal = { ok: true; timbrada: boolean } | { ok: false; error: string };

/** Timbra una global armada. Aparta el folio del consultorio y lo devuelve si el timbrado falla. */
export async function timbrarGlobal(globalId: string): Promise<ResultadoGlobal> {
  const candado = `timbrando:${randomUUID()}`;
  const tomado = await db.facturaGlobal.updateMany({
    where: { id: globalId, estado: "ABIERTA", facturapiId: null },
    data: { facturapiId: candado },
  });
  if (tomado.count !== 1) return { ok: false, error: "Esta factura global ya se está timbrando o ya se timbró." };

  const soltar = async (error: string) => {
    await db.facturaGlobal.update({ where: { id: globalId }, data: { facturapiId: null, error } });
    return { ok: false as const, error };
  };

  const g = await db.facturaGlobal.findUniqueOrThrow({
    where: { id: globalId },
    include: {
      ventas: { where: { estado: "VENTA_PUBLICO" }, include: { renglones: true } },
      profesional: true,
      consultorio: true,
      reemplaza: { select: { id: true } },
    },
  });
  if (!g.ventas.length) {
    // Todas sus ventas se facturaron a nombre de un paciente: ya no hace falta.
    await db.facturaGlobal.delete({ where: { id: globalId } });
    return { ok: true, timbrada: false };
  }
  if (!g.profesional.facturapiOrgId) return soltar("Termina tu alta para poder timbrar.");

  const { folioSiguiente } = await db.consultorio.update({
    where: { id: g.consultorioId },
    data: { folioSiguiente: { increment: 1 } },
    select: { folioSiguiente: true },
  });
  const folio = folioSiguiente - 1;
  const devolverFolio = () =>
    db.consultorio.updateMany({ where: { id: g.consultorioId, folioSiguiente: folio + 1 }, data: { folioSiguiente: folio } });

  const renglones = renglonesDeGlobal(g.ventas);
  const formaPago = formaPagoDeGlobal(g.ventas);
  const totales = totalesDeGlobal(renglones);
  const guardada = {
    serie: g.consultorio.serie,
    folio,
    timbrada: new Date(),
    creado: g.creado,
    lugarExpedicion: g.consultorio.codigoPostal,
    noCertificado: g.profesional.noCertificado,
    emisorRfc: g.profesional.rfc,
    emisorNombre: g.profesional.razonSocial,
    emisorRegimen: g.profesional.regimenFiscal,
    periodicidad: g.periodicidad,
    meses: g.meses,
    anio: g.anio,
    renglones,
    formaPago,
  };
  const cfdi = cfdiDesdeComprobante(comprobanteDeGlobal(guardada, g.ventas));
  if (totalesDelCfdi(cfdi).total !== totales.total) {
    await devolverFolio();
    return soltar("Los totales no cuadran. Avísanos desde Ayuda para revisarlo.");
  }

  let timbrada;
  try {
    timbrada = await proveedorFacturacion().timbrar(g.profesional.facturapiOrgId, cfdi);
  } catch (e) {
    await devolverFolio();
    if (e instanceof ErrorTimbrado) return soltar(e.codigo === "organizacion" ? e.message : `El servicio de timbrado la rechazó: ${e.message}`);
    return soltar("No pudimos conectar con el servicio de timbrado. Se vuelve a intentar sola en unas horas.");
  }

  await db.facturaGlobal.update({
    where: { id: globalId },
    data: {
      estado: "TIMBRADA",
      serie: guardada.serie,
      folio,
      uuid: timbrada.uuid,
      facturapiId: timbrada.id,
      timbrada: timbrada.fecha,
      error: null,
      cfdi,
      renglones,
      formaPago,
      subtotal: totales.subtotal,
      ivaTrasladado: totales.iva,
      total: totales.total,
      // Lo que dice el XML timbrado manda (con FacturAPI de pruebas, el emisor es su RFC de prueba).
      lugarExpedicion: timbrada.xml?.lugarExpedicion || guardada.lugarExpedicion,
      emisorRfc: timbrada.xml?.emisor.rfc || guardada.emisorRfc,
      emisorNombre: timbrada.xml?.emisor.nombre || guardada.emisorNombre,
      emisorRegimen: timbrada.xml?.emisor.regimen || guardada.emisorRegimen,
      noCertificado: timbrada.xml?.noCertificado || guardada.noCertificado,
    },
  });
  return { ok: true, timbrada: true };
}

/**
 * Una venta de una global ya timbrada se facturó a nombre de un paciente: se cancela la global con
 * motivo 04 y se vuelve a expedir con las demás ventas del periodo (RMF 2.7.1.35 y regla de la fila 11).
 */
export async function sacarDeGlobal(facturaId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const f = await db.factura.findUniqueOrThrow({
    where: { id: facturaId },
    select: { estado: true, facturaGlobalId: true, facturaGlobal: { include: { profesional: { select: { facturapiOrgId: true } } } } },
  });
  const g = f.facturaGlobal;
  if (f.estado !== "TIMBRADA" || !g) return { ok: true };
  // La factura nominativa ya ampara esta venta: deja de contarse en la global.
  await db.factura.update({ where: { id: facturaId }, data: { facturaGlobalId: null } });
  if (g.estado !== "TIMBRADA" || !g.facturapiId || !g.profesional.facturapiOrgId) return { ok: true };

  try {
    await proveedorDe(g.facturapiId).cancelar(g.profesional.facturapiOrgId, g.facturapiId, "04");
  } catch (e) {
    const error = e instanceof ErrorTimbrado ? e.message : "No pudimos conectar con el servicio de timbrado.";
    await db.facturaGlobal.update({ where: { id: g.id }, data: { error: `No se pudo cancelar para reexpedirla: ${error}` } });
    return { ok: false, error };
  }
  const nueva = await db.facturaGlobal.create({
    data: {
      profesionalId: g.profesionalId,
      consultorioId: g.consultorioId,
      periodicidad: g.periodicidad,
      inicio: g.inicio,
      fin: g.fin,
      meses: g.meses,
      anio: g.anio,
    },
  });
  await db.$transaction([
    db.facturaGlobal.update({
      where: { id: g.id },
      data: { estado: "CANCELADA", motivoCancelacion: "04", cancelada: new Date(), reexpedidaId: nueva.id, error: null },
    }),
    db.factura.updateMany({ where: { facturaGlobalId: g.id, estado: "VENTA_PUBLICO" }, data: { facturaGlobalId: nueva.id } }),
  ]);
  const r = await timbrarGlobal(nueva.id);
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}
